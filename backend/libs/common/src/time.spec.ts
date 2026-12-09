import { describe, expect, it } from 'vitest';
import { addDays, wibDate, wibDayOfWeek, wibMinuteOfDay, wibToUtc } from './time.js';

describe('WIB time helpers', () => {
  it('maps UTC late evening to the next WIB date', () => {
    expect(wibDate(new Date('2026-12-09T17:30:00Z'))).toBe('2026-12-10');
  });

  it('keeps the same date before WIB midnight', () => {
    expect(wibDate(new Date('2026-12-09T16:59:59Z'))).toBe('2026-12-09');
  });

  it('floors seconds in minute-of-day', () => {
    expect(wibMinuteOfDay(new Date('2026-12-09T08:15:59Z'))).toBe(15 * 60 + 15);
  });

  it('knows Saturday', () => {
    expect(wibDayOfWeek('2026-12-12')).toBe(6);
  });

  it('round-trips WIB date and minute to UTC', () => {
    expect(wibToUtc('2026-12-10', 7 * 60).toISOString()).toBe('2026-12-10T00:00:00.000Z');
  });

  it('adds days across a month boundary', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-01-02', -3)).toBe('2026-12-30');
  });
});
