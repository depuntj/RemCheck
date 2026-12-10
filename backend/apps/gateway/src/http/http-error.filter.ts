import {
  Catch,
  HttpException,
  Injectable,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { isErrorBody, type ErrorBody, type ErrorCode } from '@remcheck/contracts';
import { AuditTrail } from '../audit/audit.js';
import type { AuditedRequest } from '../audit/audit-entry.js';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'VALIDATION',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PHOTO_TOO_LARGE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

function normalize(exception: unknown): ErrorBody {
  if (!(exception instanceof HttpException)) {
    return { statusCode: 500, code: 'INTERNAL', message: 'Something went wrong' };
  }
  const statusCode = exception.getStatus();
  const response = exception.getResponse();
  if (isErrorBody(response)) return response;
  const message = (response as { message?: string | string[] }).message ?? exception.message;
  const body: ErrorBody = {
    statusCode,
    code: CODE_BY_STATUS[statusCode] ?? 'INTERNAL',
    message: Array.isArray(message) ? 'Some fields are invalid' : message,
  };
  if (Array.isArray(message)) body.details = { problems: message };
  return body;
}

/** Also records refused audited requests, including those a guard turned away. */
@Catch()
@Injectable()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpError');

  constructor(private readonly trail: AuditTrail) {}

  async catch(exception: unknown, host: ArgumentsHost) {
    const body = normalize(exception);
    if (body.statusCode >= 500) this.logger.error(exception);
    const http = host.switchToHttp();
    await this.trail.write(http.getRequest<Request & AuditedRequest>(), {
      statusCode: body.statusCode,
      error: body,
    });
    http.getResponse<Response>().status(body.statusCode).json(body);
  }
}
