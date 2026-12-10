import type { DayType, LeaveType, OvertimeStatus, Tenure, YearTally } from '@remcheck/contracts';
import { addDays } from '@remcheck/common';
import { workingDays } from '../leave/leave-rules.js';

export interface DayRecord {
  workDate: string;
  dayType: DayType;
  isLate: boolean;
  isShortHours: boolean | null;
  hasCheckOut: boolean;
  workedMinutes: number | null;
  overtimeStatus: OvertimeStatus | null;
}

/** An approved leave request. */
export interface LeaveSpan {
  type: LeaveType;
  startDate: string;
  endDate: string;
}

export interface YearInput {
  year: number;
  today: string;
  holidays: ReadonlySet<string>;
  tenure: Tenure;
  records: DayRecord[];
  leave: LeaveSpan[];
}

const LEAVE_FIELD = {
  ANNUAL: 'annualLeave',
  SICK: 'sickLeave',
  PERSONAL: 'personalLeave',
} as const satisfies Record<LeaveType, keyof YearTally>;

export const emptyTally = (): YearTally => ({
  workdays: 0,
  present: 0,
  late: 0,
  shortHours: 0,
  missingCheckout: 0,
  absent: 0,
  annualLeave: 0,
  sickLeave: 0,
  personalLeave: 0,
  overtimeDays: 0,
  workedMinutes: 0,
});

const monthOf = (date: string) => Number(date.slice(5, 7)) - 1;

/**
 * Tallies a year for one employee, by month and in total. Nothing past today is counted,
 * and today is never absent: the employee may still check in.
 */
export function tallyYear({ year, today, holidays, tenure, records, leave }: YearInput): {
  totals: YearTally;
  months: YearTally[];
} {
  const months = Array.from({ length: 12 }, emptyTally);
  const yearStart = `${year}-01-01`;
  const last = [`${year}-12-31`, today, tenure.leftOn].filter((d): d is string => d !== null);
  const from = tenure.hireDate > yearStart ? tenure.hireDate : yearStart;
  const to = last.reduce((a, b) => (a < b ? a : b));
  const expected = from <= to ? workingDays(from, to, holidays) : [];

  const covered = new Set<string>();
  for (const r of records) {
    if (!r.workDate.startsWith(`${year}-`) || r.workDate > today) continue;
    const month = months[monthOf(r.workDate)];
    if (r.dayType === 'WORKDAY') {
      month.present += 1;
      covered.add(r.workDate);
    } else if (r.overtimeStatus === 'APPROVED') {
      month.overtimeDays += 1;
    }
    if (r.isLate) month.late += 1;
    if (r.isShortHours === true) month.shortHours += 1;
    if (!r.hasCheckOut && r.workDate < today) month.missingCheckout += 1;
    month.workedMinutes += r.workedMinutes ?? 0;
  }

  const expectedSet = new Set(expected);
  for (const span of leave) {
    for (const day of workingDays(span.startDate, span.endDate, holidays)) {
      if (!expectedSet.has(day) || covered.has(day)) continue;
      months[monthOf(day)][LEAVE_FIELD[span.type]] += 1;
      covered.add(day);
    }
  }

  const yesterday = addDays(today, -1);
  for (const day of expected) {
    const month = months[monthOf(day)];
    month.workdays += 1;
    if (day <= yesterday && !covered.has(day)) month.absent += 1;
  }

  return { totals: sumTallies(months), months };
}

export function sumTallies(tallies: YearTally[]): YearTally {
  const total = emptyTally();
  for (const tally of tallies) {
    for (const key of Object.keys(total) as (keyof YearTally)[]) total[key] += tally[key];
  }
  return total;
}
