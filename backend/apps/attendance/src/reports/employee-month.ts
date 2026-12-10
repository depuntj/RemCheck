import type { DayKind, LeaveType, Tenure } from '@remcheck/contracts';
import { addDays, classifyDay } from '@remcheck/common';
import { datesBetween } from '../leave/leave-rules.js';
import type { LeaveSpan } from './yearly-tally.js';

export interface MonthInput<A> {
  /** `YYYY-MM`. */
  month: string;
  today: string;
  /** Holiday names by date. */
  holidays: ReadonlyMap<string, string>;
  tenure: Tenure;
  records: ReadonlyMap<string, A>;
  /** Approved leave only. */
  leave: LeaveSpan[];
}

export interface ClassifiedDay<A> {
  date: string;
  kind: DayKind;
  attendance: A | null;
  leaveType: LeaveType | null;
  holiday: string | null;
}

export function monthBounds(month: string): { from: string; to: string } {
  const from = `${month}-01`;
  const nextMonth = addDays(`${month}-28`, 4).slice(0, 7);
  return { from, to: addDays(`${nextMonth}-01`, -1) };
}

/** Every day of the month, labelled the way the yearly tally counts it. */
export function classifyMonth<A>({
  month,
  today,
  holidays,
  tenure,
  records,
  leave,
}: MonthInput<A>): ClassifiedDay<A>[] {
  const { from, to } = monthBounds(month);
  const holidayDates = new Set(holidays.keys());
  const leaveOn = (date: string) =>
    leave.find((span) => span.startDate <= date && date <= span.endDate)?.type ?? null;

  return datesBetween(from, to).map((date) => {
    const day: ClassifiedDay<A> = {
      date,
      kind: 'ABSENT',
      attendance: records.get(date) ?? null,
      leaveType: null,
      holiday: holidays.get(date) ?? null,
    };
    const dayType = classifyDay(date, holidayDates);
    if (day.attendance !== null) return { ...day, kind: 'PRESENT' };
    if (date < tenure.hireDate || (tenure.leftOn !== null && date > tenure.leftOn)) {
      return { ...day, kind: 'NOT_EMPLOYED' };
    }
    if (dayType !== 'WORKDAY') return { ...day, kind: dayType };
    const leaveType = leaveOn(date);
    if (leaveType) return { ...day, kind: 'LEAVE', leaveType };
    if (date >= today) return { ...day, kind: 'UPCOMING' };
    return day;
  });
}
