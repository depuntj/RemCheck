import { wibDayOfWeek } from './time.js';
import {
  latestOnTimeStart,
  type DayType,
  type OvertimeStatus,
  type Schedule,
} from '@remcheck/contracts';

export type { DayType, OvertimeStatus, Schedule };
export { latestOnTimeStart };

export function classifyDay(workDate: string, holidayDates: ReadonlySet<string>): DayType {
  if (holidayDates.has(workDate)) return 'HOLIDAY';
  const dayOfWeek = wibDayOfWeek(workDate);
  return dayOfWeek === 0 || dayOfWeek === 6 ? 'WEEKEND' : 'WORKDAY';
}

export function isLate(checkInMinute: number, schedule: Schedule, day: DayType): boolean {
  return day === 'WORKDAY' && checkInMinute > latestOnTimeStart(schedule);
}

export function isShortHours(
  checkInMinute: number,
  checkOutMinute: number,
  schedule: Schedule,
  day: DayType,
): boolean {
  if (day !== 'WORKDAY') return false;
  const effectiveStart = Math.max(checkInMinute, schedule.windowStart);
  return checkOutMinute - effectiveStart < schedule.minWorkMinutes;
}

export function isMissingCheckout(
  workDate: string,
  checkOutAt: Date | null,
  today: string,
): boolean {
  return checkOutAt === null && workDate < today;
}

export function overtimeStatusFor(day: DayType): OvertimeStatus | null {
  return day === 'WORKDAY' ? null : 'PENDING';
}
