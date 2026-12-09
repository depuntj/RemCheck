import type { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { appError, isErrorBody, type Actor, type Pattern } from '@remcheck/contracts';

const TIMEOUT_MS = 5_000;

/** Calls another service, passing its domain errors through unchanged. */
export async function call<T>(
  client: ClientProxy,
  service: string,
  pattern: Pattern,
  actor: Actor,
  data: unknown,
): Promise<T> {
  try {
    return await firstValueFrom(client.send<T>(pattern, { actor, data }).pipe(timeout(TIMEOUT_MS)));
  } catch (err) {
    if (isErrorBody(err)) throw appError(err.code, err.statusCode, err.message, err.details);
    throw appError('SERVICE_UNAVAILABLE', 503, `The ${service} service is not responding`);
  }
}
