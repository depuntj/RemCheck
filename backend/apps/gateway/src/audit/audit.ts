import {
  Injectable,
  Logger,
  RequestMethod,
  SetMetadata,
  type CallHandler,
  type CanActivate,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import { mergeMap, type Observable } from 'rxjs';
import { P, type AuditAction } from '@remcheck/contracts';
import { RpcClient } from '../rpc/rpc-client.js';
import { auditEntry, type AuditedRequest, type AuditResult } from './audit-entry.js';

export const AUDIT = 'audit';

/** Logs every call to this route, done or refused, under `action`; `null` opts the route out. */
export const Audit = (action: AuditAction | null) => SetMetadata(AUDIT, action);

@Injectable()
export class AuditTrail {
  private readonly logger = new Logger('Audit');

  constructor(private readonly rpc: RpcClient) {}

  /** A lost entry is reported, never turned into a failed request. */
  async write(req: AuditedRequest, result: AuditResult): Promise<void> {
    const entry = auditEntry(req, result);
    if (!entry) return;
    try {
      await this.rpc.send('auth', P.AUDIT_RECORD, null, entry);
    } catch (err) {
      this.logger.error(`Could not record ${entry.action}`, err);
    }
  }
}

/**
 * Registered as the first guard, so the request carries its action even when a later guard
 * (rate limit, sign-in, role) refuses it and only the error filter sees it afterwards.
 */
@Injectable()
export class AuditGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const action = this.reflector.get<AuditAction | null | undefined>(AUDIT, context.getHandler());
    if (action) context.switchToHttp().getRequest<AuditedRequest>().audit = { action };
    return true;
  }
}

/** Records successes; refusals and faults are recorded by the error filter. */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly trail: AuditTrail) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<AuditedRequest>();
    if (!req.audit) return next.handle();
    const handler = context.getHandler();
    // Nest sets the status after interceptors run, so it is read from the route instead.
    const statusCode =
      (Reflect.getMetadata(HTTP_CODE_METADATA, handler) as number | undefined) ??
      (Reflect.getMetadata(METHOD_METADATA, handler) === RequestMethod.POST ? 201 : 200);
    return next.handle().pipe(
      mergeMap(async (body: unknown) => {
        await this.trail.write(req, { statusCode, body });
        return body;
      }),
    );
  }
}
