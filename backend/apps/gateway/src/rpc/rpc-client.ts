import { HttpException, Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { isErrorBody, type Actor, type ErrorBody, type Pattern } from '@remcheck/contracts';

export const AUTH_SERVICE = 'AUTH_SERVICE';
export const EMPLOYEE_SERVICE = 'EMPLOYEE_SERVICE';
export const ATTENDANCE_SERVICE = 'ATTENDANCE_SERVICE';

export type ServiceName = 'auth' | 'employee' | 'attendance';

const TIMEOUT_MS = 8_000;

export function toHttpException(err: unknown): HttpException {
  if (isErrorBody(err)) return new HttpException(err, err.statusCode);
  const body: ErrorBody = {
    statusCode: 503,
    code: 'SERVICE_UNAVAILABLE',
    message: 'A backend service is not responding, please try again',
  };
  return new HttpException(body, 503, { cause: err });
}

@Injectable()
export class RpcClient {
  private readonly clients: Record<ServiceName, ClientProxy>;

  constructor(
    @Inject(AUTH_SERVICE) auth: ClientProxy,
    @Inject(EMPLOYEE_SERVICE) employee: ClientProxy,
    @Inject(ATTENDANCE_SERVICE) attendance: ClientProxy,
  ) {
    this.clients = { auth, employee, attendance };
  }

  /** Sends `{ actor, data }`; pass `actor: null` only for the pre-login auth patterns. */
  async send<T>(service: ServiceName, pattern: Pattern, actor: Actor | null, data: unknown = {}) {
    const payload = actor === null ? data : { actor, data };
    try {
      return await firstValueFrom(
        this.clients[service].send<T>(pattern, payload).pipe(timeout(TIMEOUT_MS)),
      );
    } catch (err) {
      throw toHttpException(err);
    }
  }
}
