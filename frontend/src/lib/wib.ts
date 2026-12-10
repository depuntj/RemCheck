const ZONE = 'Asia/Jakarta';
const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

const timeParts = new Intl.DateTimeFormat('id-ID', {
  timeZone: ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const dateParts = (timeZone: string) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const wibDateParts = dateParts(ZONE);
const calendarDateParts = dateParts('UTC');

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? '';
}

/** "15.20": Indonesian clock style, always WIB. */
export function formatWibTime(iso: string): string {
  const parts = timeParts.formatToParts(new Date(iso));
  return `${part(parts, 'hour')}.${part(parts, 'minute')}`;
}

/** "Rabu, 9 Desember 2026". A plain YYYY-MM-DD is a calendar date, not an instant. */
export function formatWibDate(value: string): string {
  const isPlain = PLAIN_DATE.test(value);
  const formatter = isPlain ? calendarDateParts : wibDateParts;
  const parts = formatter.formatToParts(new Date(isPlain ? `${value}T00:00:00Z` : value));
  return `${part(parts, 'weekday')}, ${part(parts, 'day')} ${part(parts, 'month')} ${part(parts, 'year')}`;
}

const shortDate = new Intl.DateTimeFormat('id-ID', {
  timeZone: ZONE,
  day: 'numeric',
  month: 'short',
});

/** "9 Des, 10.00": compact WIB date and time for timelines and tables. */
export function formatWibShort(iso: string): string {
  return `${shortDate.format(new Date(iso))}, ${formatWibTime(iso)}`;
}

/** "3 j 20 m" for durations of work. */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} m`;
  return m === 0 ? `${h} j` : `${h} j ${m} m`;
}

// WIB is UTC+7 all year: Indonesia keeps no daylight saving.
const WIB_OFFSET_MS = 7 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** The WIB calendar date of an instant, as YYYY-MM-DD. */
export function wibDate(at: Date): string {
  return new Date(at.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The instant of a WIB wall-clock time on a WIB date, as an ISO string. */
export function wibInstant(date: string, hhmm: string): string {
  const at = Date.parse(`${date}T00:00:00Z`) + hhmmToMinutes(hhmm) * 60_000 - WIB_OFFSET_MS;
  return new Date(at).toISOString();
}

/** "08:05": an instant as a WIB time-input value. */
export function wibHHmm(iso: string): string {
  return formatWibTime(iso).replace('.', ':');
}

/** First and last day of a YYYY-MM month. */
export function monthRange(month: string): { from: string; to: string } {
  const [year, index] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

const monthName = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

/** "Desember 2026". */
export function formatMonth(month: string): string {
  return monthName.format(new Date(`${month}-01T00:00:00Z`));
}

export function minutesToHHmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function hhmmToMinutes(value: string): number {
  const match = HHMM.exec(value);
  if (!match) throw new Error(`Expected HH:mm, got "${value}"`);
  return Number(match[1]) * 60 + Number(match[2]);
}

const compactDate = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** "5 Jan 2026", for a YYYY-MM-DD calendar date. */
export function formatCalendarDate(date: string): string {
  return compactDate.format(new Date(`${date}T00:00:00Z`));
}
