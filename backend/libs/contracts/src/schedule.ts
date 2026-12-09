import type { Schedule } from './employee.js';

/** Latest check-in, in minutes after WIB midnight, that still counts as on time. */
export function latestOnTimeStart(schedule: Schedule): number {
  return schedule.windowEnd - schedule.minWorkMinutes + schedule.toleranceMinutes;
}
