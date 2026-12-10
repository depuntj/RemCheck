/**
 * The year every annual holiday is stored under. A leap year, so 29 February can be stored;
 * only the month and day mean anything.
 */
export const ANNUAL_YEAR = 2000;

export interface HolidayRule {
  date: string;
  name: string;
  annual: boolean;
}

const isRealDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;

export function storedDate(date: string, annual: boolean): string {
  return annual ? `${ANNUAL_YEAR}${date.slice(4)}` : date;
}

/**
 * Every holiday date from `from` to `to` inclusive, with its name, in date order. Where two
 * rules share a date, the later one in `rules` names it.
 */
export function expandHolidays(
  rules: readonly HolidayRule[],
  from: string,
  to: string,
): Map<string, string> {
  const days: [string, string][] = [];
  const firstYear = Number(from.slice(0, 4));
  const lastYear = Number(to.slice(0, 4));
  for (const rule of rules) {
    if (!rule.annual) {
      if (from <= rule.date && rule.date <= to) days.push([rule.date, rule.name]);
      continue;
    }
    for (let year = firstYear; year <= lastYear; year += 1) {
      const date = `${year}${rule.date.slice(4)}`;
      if (from <= date && date <= to && isRealDate(date)) days.push([date, rule.name]);
    }
  }
  return new Map(days.sort(([a], [b]) => a.localeCompare(b)));
}
