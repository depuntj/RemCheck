import { Injectable, Logger } from '@nestjs/common';
import { P, type Actor, type EmployeeDto } from '@remcheck/contracts';
import { RpcClient } from '../rpc/rpc-client.js';
import type { CreateEmployeeBody, UpdateEmployeeBody } from './employee.dto.js';

/** Keeps an employee record and its login in step across the employee and auth services. */
@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(private readonly rpc: RpcClient) {}

  async create(actor: Actor, { password, role, ...input }: CreateEmployeeBody) {
    const employee = await this.rpc.send<EmployeeDto>('employee', P.EMPLOYEES_CREATE, actor, input);
    try {
      await this.rpc.send('auth', P.AUTH_CREATE_ACCOUNT, actor, {
        employeeId: employee.id,
        email: employee.email,
        fullName: employee.fullName,
        password,
        role: role ?? 'EMPLOYEE',
      });
    } catch (err) {
      await this.undo('purge new employee', () =>
        this.rpc.send('employee', P.EMPLOYEES_PURGE, actor, { id: employee.id }),
      );
      throw err;
    }
    return employee;
  }

  async update(actor: Actor, id: string, changes: UpdateEmployeeBody) {
    const before = await this.rpc.send<EmployeeDto>('employee', P.EMPLOYEES_GET, actor, { id });
    const after = await this.rpc.send<EmployeeDto>('employee', P.EMPLOYEES_UPDATE, actor, {
      id,
      ...changes,
    });
    if (after.email === before.email && after.fullName === before.fullName) return after;
    try {
      await this.rpc.send('auth', P.AUTH_UPDATE_IDENTITY, actor, {
        employeeId: id,
        email: after.email,
        fullName: after.fullName,
      });
    } catch (err) {
      await this.undo('restore employee identity', () =>
        this.rpc.send('employee', P.EMPLOYEES_UPDATE, actor, {
          id,
          email: before.email,
          fullName: before.fullName,
        }),
      );
      throw err;
    }
    return after;
  }

  /**
   * Locks first: locking is idempotent, so if the delete then fails the employee stays
   * listed and HR can retry, where the reverse order would hide a still-active login.
   */
  async remove(actor: Actor, id: string) {
    await this.rpc.send('auth', P.AUTH_LOCK_BY_EMPLOYEE, actor, { employeeId: id });
    await this.rpc.send('employee', P.EMPLOYEES_DELETE, actor, { id });
  }

  private async undo(what: string, step: () => Promise<unknown>) {
    try {
      await step();
    } catch (err) {
      this.logger.error(`Could not ${what}; records may be out of step`, err);
    }
  }
}
