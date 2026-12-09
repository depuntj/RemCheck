import { appError, type Schedule } from '@remcheck/contracts';

const LAST_MINUTE_OF_DAY = 23 * 60 + 59;
const MAX_TOLERANCE_MINUTES = 120;

export interface CustomScheduleFields {
  customWindowStart: number | null;
  customWindowEnd: number | null;
  customMinWorkMinutes: number | null;
  customToleranceMinutes: number | null;
}

export interface NamedSchedule extends Schedule {
  name: string;
}

export function validateSchedule(schedule: Schedule): void {
  const { windowStart, windowEnd, minWorkMinutes, toleranceMinutes } = schedule;
  const problems: string[] = [];
  if (!(windowStart >= 0 && windowStart < windowEnd && windowEnd <= LAST_MINUTE_OF_DAY)) {
    problems.push('The work window must start before it ends, within one day');
  }
  if (!(minWorkMinutes > 0 && minWorkMinutes <= windowEnd - windowStart)) {
    problems.push('Minimum hours must fit inside the work window');
  }
  if (!(toleranceMinutes >= 0 && toleranceMinutes <= MAX_TOLERANCE_MINUTES)) {
    problems.push(`Tolerance must be between 0 and ${MAX_TOLERANCE_MINUTES} minutes`);
  }
  if (problems.length > 0) throw appError('VALIDATION', 400, problems.join('. '), { problems });
}

export function customScheduleOf(fields: CustomScheduleFields): Schedule | null {
  const { customWindowStart, customWindowEnd, customMinWorkMinutes, customToleranceMinutes } =
    fields;
  if (
    customWindowStart === null ||
    customWindowEnd === null ||
    customMinWorkMinutes === null ||
    customToleranceMinutes === null
  ) {
    return null;
  }
  return {
    windowStart: customWindowStart,
    windowEnd: customWindowEnd,
    minWorkMinutes: customMinWorkMinutes,
    toleranceMinutes: customToleranceMinutes,
  };
}

export function resolveSchedule(
  employee: CustomScheduleFields,
  named: NamedSchedule | null,
): { schedule: Schedule; scheduleName: string | null } {
  if (named) {
    const { name, windowStart, windowEnd, minWorkMinutes, toleranceMinutes } = named;
    return {
      schedule: { windowStart, windowEnd, minWorkMinutes, toleranceMinutes },
      scheduleName: name,
    };
  }
  const custom = customScheduleOf(employee);
  if (!custom) throw appError('VALIDATION', 400, 'Employee has no work schedule');
  return { schedule: custom, scheduleName: null };
}
