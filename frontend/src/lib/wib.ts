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
