import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { appError, isErrorBody, P, type Actor, type EffectiveSchedule } from '@remcheck/contracts';

export const EMPLOYEE_SERVICE = 'EMPLOYEE_SERVICE';

/** The attendance service's view of the employee service. */
@Injectable()
export class EmployeeDirectory {
  constructor(@Inject(EMPLOYEE_SERVICE) private readonly client: ClientProxy) {}

  effectiveSchedule(actor: Actor, employeeId: string): Promise<EffectiveSchedule> {
    return this.send(P.EMPLOYEES_EFFECTIVE_SCHEDULE, actor, { employeeId });
  }

  private async send<T>(pattern: string, actor: Actor, data: unknown): Promise<T> {
    try {
      return await firstValueFrom(
        this.client.send<T>(pattern, { actor, data }).pipe(timeout(5_000)),
      );
    } catch (err) {
      if (isErrorBody(err)) throw appError(err.code, err.statusCode, err.message, err.details);
      throw appError('SERVICE_UNAVAILABLE', 503, 'The employee service is not responding');
    }
  }
}
