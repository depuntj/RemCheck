import type { PageQuery } from './actor.js';

/** Times of day are minutes after midnight, WIB. */
export interface Schedule {
  windowStart: number;
  windowEnd: number;
  minWorkMinutes: number;
  toleranceMinutes: number;
}

export interface IdRef {
  id: string;
}

export interface DepartmentInput {
  name: string;
  code: string;
}

export interface DepartmentDto extends DepartmentInput {
  id: string;
}

export interface PositionInput {
  name: string;
  departmentId: string;
}

export interface PositionDto extends PositionInput {
  id: string;
  departmentName: string;
}

export interface WorkScheduleInput extends Schedule {
  name: string;
  isDefault?: boolean;
}

export interface WorkScheduleDto extends Schedule {
  id: string;
  name: string;
  isDefault: boolean;
}

export type ScheduleMode = 'NAMED' | 'CUSTOM';

export interface EmployeeInput {
  employeeNumber: string;
  fullName: string;
  email: string;
  phone?: string | null;
  departmentId: string;
  positionId: string;
  scheduleMode?: ScheduleMode;
  scheduleId?: string | null;
  customSchedule?: Schedule | null;
  locationRequired?: boolean;
  /** Working days of annual leave a year. */
  annualLeaveDays?: number;
  hireDate: string;
}

export type EmployeeUpdate = IdRef & Partial<EmployeeInput>;

export interface EmployeeDto {
  id: string;
  employeeNumber: string;
  fullName: string;
  email: string;
  phone: string | null;
  department: { id: string; name: string };
  position: { id: string; name: string };
  scheduleMode: ScheduleMode;
  scheduleId: string | null;
  scheduleName: string | null;
  schedule: Schedule;
  locationRequired: boolean;
  annualLeaveDays: number;
  hireDate: string;
}

/** HR sets the allowance without touching the rest of the record, which IT owns. */
export interface LeaveAllowanceUpdate {
  id: string;
  days: number;
}

export interface EmployeeSummary {
  id: string;
  employeeNumber: string;
  fullName: string;
  departmentId: string;
  departmentName: string;
  positionName: string;
  isDeleted: boolean;
}

export interface EmployeeListQuery extends PageQuery {
  departmentId?: string;
}

export interface EmployeeIds {
  ids: string[];
}

export interface EffectiveSchedule {
  schedule: Schedule;
  scheduleName: string | null;
  locationRequired: boolean;
}
