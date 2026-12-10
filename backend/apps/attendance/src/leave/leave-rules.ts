import {
  ANNUAL_LEAVE_DAYS,
  appError,
  type LeaveBalance,
  type LeaveStatus,
  type LeaveType,
} from '@remcheck/contracts';
import { addDays, classifyDay } from '@remcheck/common';

/** Sick leave is usually requested after the fact; older days go through HR directly. */
export const LEAVE_BACKDATE_DAYS = 30;
export const LEAVE_MAX_SPAN_DAYS = 31;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isDate = (value: unknown): value is string =>
  typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(value));

export interface DateSpan {
  startDate: string;
  endDate: string;
}

export function datesBetween(start: string, end: string): string[] {
  const dates: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) dates.push(day);
  return dates;
}

export function workingDays(start: string, end: string, holidays: ReadonlySet<string>): string[] {
  return datesBetween(start, end).filter((day) => classifyDay(day, holidays) === 'WORKDAY');
}

/**
 * Leave stays inside one calendar year so it is charged to one year's allowance, and a
 * single request is capped so a typo cannot book months away.
 */
export function assertLeaveRange(start: string, end: string, today: string): void {
  if (!isDate(start) || !isDate(end)) {
    throw appError('VALIDATION', 400, 'Dates must be YYYY-MM-DD');
  }
  if (end < start) throw appError('VALIDATION', 400, 'The end date must not be before the start');
  if (start < addDays(today, -LEAVE_BACKDATE_DAYS)) {
    throw appError('VALIDATION', 400, `Leave can start at most ${LEAVE_BACKDATE_DAYS} days ago`);
  }
  if (start.slice(0, 4) !== end.slice(0, 4)) {
    throw appError('VALIDATION', 400, 'Split leave that crosses into a new year into two requests');
  }
  if (end > addDays(start, LEAVE_MAX_SPAN_DAYS - 1)) {
    throw appError('VALIDATION', 400, `One request covers at most ${LEAVE_MAX_SPAN_DAYS} days`);
  }
}

export function overlaps(a: DateSpan, b: DateSpan): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

export interface LeaveCharge {
  type: LeaveType;
  status: LeaveStatus;
  startDate: string;
  days: number;
}

export function annualBalance(year: number, leave: LeaveCharge[]): LeaveBalance {
  const annual = leave.filter((l) => l.type === 'ANNUAL' && l.startDate.startsWith(`${year}-`));
  const sum = (status: LeaveStatus) =>
    annual.filter((l) => l.status === status).reduce((total, l) => total + l.days, 0);
  const used = sum('APPROVED');
  const pending = sum('PENDING');
  return {
    year,
    allowance: ANNUAL_LEAVE_DAYS,
    used,
    pending,
    remaining: Math.max(0, ANNUAL_LEAVE_DAYS - used - pending),
  };
}

/** Approved leave can be withdrawn until its first day; after that it has been taken. */
export function isCancellable(
  leave: { status: LeaveStatus; startDate: string },
  today: string,
): boolean {
  if (leave.status === 'PENDING') return true;
  return leave.status === 'APPROVED' && leave.startDate > today;
}
