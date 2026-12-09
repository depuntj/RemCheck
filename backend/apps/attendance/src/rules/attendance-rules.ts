import { wibDayOfWeek } from '@remcheck/common';

/** Times of day are minutes after midnight, WIB. */
export interface Schedule {
  windowStart: number;
  windowEnd: number;
  minWorkMinutes: number;
  toleranceMinutes: number;
}

export type DayType = 'WORKDAY' | 'WEEKEND' | 'HOLIDAY';

export type OvertimeStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export function classifyDay(workDate: string, holidayDates: ReadonlySet<string>): DayType {
  if (holidayDates.has(workDate)) return 'HOLIDAY';
  const dayOfWeek = wibDayOfWeek(workDate);
  return dayOfWeek === 0 || dayOfWeek === 6 ? 'WEEKEND' : 'WORKDAY';
}

export function latestOnTimeStart(schedule: Schedule): number {
  return schedule.windowEnd - schedule.minWorkMinutes + schedule.toleranceMinutes;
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
