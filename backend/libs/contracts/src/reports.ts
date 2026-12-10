import type { AttendanceDto } from './attendance.js';
import type { EmployeeSummary } from './employee.js';
import type { LeaveType } from './leave.js';

/** One employee's attendance and leave over a stretch of days; every count is in days. */
export interface YearTally {
  /** Weekdays that are not holidays, inside the employee's tenure and up to today. */
  workdays: number;
  present: number;
  late: number;
  shortHours: number;
  missingCheckout: number;
  /** Past workdays with neither attendance nor approved leave. */
  absent: number;
  annualLeave: number;
  sickLeave: number;
  personalLeave: number;
  /** Weekend and holiday work that HR approved as overtime. */
  overtimeDays: number;
  workedMinutes: number;
}

export interface YearlyReportRow {
  employee: EmployeeSummary;
  totals: YearTally;
  /** January to December. */
  months: YearTally[];
}

export interface YearlyReport {
  year: number;
  /** The last date counted: today for the current year, otherwise 31 December. */
  through: string;
  rows: YearlyReportRow[];
}

export interface YearlyReportQuery {
  year: number;
  departmentId?: string;
  employeeId?: string;
}

/** An employee's tenure, for knowing which days they were expected to work. */
export interface Tenure {
  hireDate: string;
  /** The WIB date the employee was removed, or null while employed. */
  leftOn: string | null;
}

export interface RosterEntry extends EmployeeSummary, Tenure {}

/** Employees who worked here at some point between two WIB dates. */
export interface RosterQuery {
  from: string;
  to: string;
  departmentId?: string;
  employeeId?: string;
}

/**
 * What one calendar day was for an employee, checked in this order:
 * - `PRESENT`: there is an attendance record (weekend and holiday work included)
 * - `NOT_EMPLOYED`: before the hire date or after the employee left
 * - `HOLIDAY`, `WEEKEND`: not a workday
 * - `LEAVE`: an approved leave request covers it
 * - `UPCOMING`: today or later, so not yet absent
 * - `ABSENT`: a past workday with neither attendance nor approved leave
 */
export type DayKind =
  'PRESENT' | 'NOT_EMPLOYED' | 'HOLIDAY' | 'WEEKEND' | 'LEAVE' | 'UPCOMING' | 'ABSENT';

export interface EmployeeDay {
  date: string;
  kind: DayKind;
  attendance: AttendanceDto | null;
  leaveType: LeaveType | null;
  holiday: string | null;
}

/** `month` is `YYYY-MM`. */
export interface EmployeeMonthQuery {
  employeeId: string;
  month: string;
}

export interface EmployeeMonth {
  month: string;
  /** Every day of the month, in order. */
  days: EmployeeDay[];
}
