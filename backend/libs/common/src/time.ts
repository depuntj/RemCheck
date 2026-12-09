// WIB has no daylight saving, so a fixed offset is exact and avoids a tz database dependency.
export const WIB_OFFSET_MINUTES = 7 * 60;

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

function shiftToWib(at: Date): Date {
  return new Date(at.getTime() + WIB_OFFSET_MINUTES * MINUTE_MS);
}

export function wibDate(at: Date): string {
  return shiftToWib(at).toISOString().slice(0, 10);
}

export function wibMinuteOfDay(at: Date): number {
  const shifted = shiftToWib(at);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

export function wibDayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function wibToUtc(date: string, minuteOfDay: number): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) + (minuteOfDay - WIB_OFFSET_MINUTES) * MINUTE_MS);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
