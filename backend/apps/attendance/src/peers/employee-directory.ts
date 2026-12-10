import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import {
  P,
  type Actor,
  type EffectiveSchedule,
  type EmployeeSummary,
  type RosterEntry,
  type RosterQuery,
} from '@remcheck/contracts';
import { call } from './rpc.js';

export const EMPLOYEE_SERVICE = 'EMPLOYEE_SERVICE';

/** The attendance service's view of the employee service. */
@Injectable()
export class EmployeeDirectory {
  constructor(@Inject(EMPLOYEE_SERVICE) private readonly client: ClientProxy) {}

  effectiveSchedule(actor: Actor, employeeId: string): Promise<EffectiveSchedule> {
    return call(this.client, 'employee', P.EMPLOYEES_EFFECTIVE_SCHEDULE, actor, { employeeId });
  }

  /** Includes soft-deleted employees, so old records keep their names. */
  async summaries(actor: Actor, ids: string[]): Promise<Map<string, EmployeeSummary>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await call<EmployeeSummary[]>(
      this.client,
      'employee',
      P.EMPLOYEES_GET_MANY,
      actor,
      { ids: unique },
    );
    return new Map(rows.map((row) => [row.id, row]));
  }

  async leaveAllowance(actor: Actor, employeeId: string): Promise<number> {
    const { days } = await call<{ days: number }>(
      this.client,
      'employee',
      P.EMPLOYEES_LEAVE_ALLOWANCE,
      actor,
      { employeeId },
    );
    return days;
  }

  roster(actor: Actor, query: RosterQuery): Promise<RosterEntry[]> {
    return call(this.client, 'employee', P.EMPLOYEES_ROSTER, actor, query);
  }

  activeIds(actor: Actor, departmentId?: string): Promise<string[]> {
    return call(this.client, 'employee', P.EMPLOYEES_ACTIVE_IDS, actor, { departmentId });
  }
}
