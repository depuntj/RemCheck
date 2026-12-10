import { describe, expect, it } from 'vitest';
import { ANNUAL_YEAR, expandHolidays, storedDate } from './holiday-calendar.js';

const once = (date: string, name: string) => ({ date, name, annual: false });
const yearly = (monthDay: string, name: string) => ({
  date: `${ANNUAL_YEAR}-${monthDay}`,
  name,
  annual: true,
});

describe('expandHolidays', () => {
  it('keeps one-off holidays inside the range only', () => {
    const days = expandHolidays(
      [once('2026-12-24', 'Cuti bersama'), once('2027-01-02', 'Lain')],
      '2026-12-01',
      '2026-12-31',
    );
    expect([...days]).toEqual([['2026-12-24', 'Cuti bersama']]);
  });

  it('repeats an annual holiday in every year the range touches', () => {
    const days = expandHolidays([yearly('01-01', 'Tahun Baru')], '2025-06-01', '2027-06-01');
    expect([...days.keys()]).toEqual(['2026-01-01', '2027-01-01']);
    expect(days.get('2027-01-01')).toBe('Tahun Baru');
  });

  it('only lands an annual 29 February in leap years', () => {
    const days = expandHolidays([yearly('02-29', 'Kabisat')], '2027-01-01', '2028-12-31');
    expect([...days.keys()]).toEqual(['2028-02-29']);
  });

  it('lets a later rule name a date an earlier one also covers', () => {
    const days = expandHolidays(
      [yearly('12-25', 'Natal'), once('2026-12-25', 'Natal dan cuti bersama')],
      '2026-12-01',
      '2026-12-31',
    );
    expect([...days]).toEqual([['2026-12-25', 'Natal dan cuti bersama']]);
  });

  it('returns the dates in order', () => {
    const days = expandHolidays(
      [yearly('12-25', 'Natal'), once('2026-08-18', 'Cuti bersama'), yearly('08-17', 'HUT RI')],
      '2026-01-01',
      '2026-12-31',
    );
    expect([...days.keys()]).toEqual(['2026-08-17', '2026-08-18', '2026-12-25']);
  });
});

describe('storedDate', () => {
  it('keeps the year of a one-off holiday and drops it from an annual one', () => {
    expect(storedDate('2026-08-17', false)).toBe('2026-08-17');
    expect(storedDate('2026-08-17', true)).toBe(`${ANNUAL_YEAR}-08-17`);
  });
});
