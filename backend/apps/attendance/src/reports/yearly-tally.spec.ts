import { describe, expect, it } from 'vitest';
import { tallyYear, type DayRecord, type YearInput } from './yearly-tally.js';

const record = (workDate: string, extra: Partial<DayRecord> = {}): DayRecord => ({
  workDate,
  dayType: 'WORKDAY',
  isLate: false,
  isShortHours: false,
  hasCheckOut: true,
  workedMinutes: 480,
  overtimeStatus: null,
  ...extra,
});

const input = (extra: Partial<YearInput> = {}): YearInput => ({
  year: 2026,
  today: '2026-12-11',
  holidays: new Set(),
  tenure: { hireDate: '2026-12-07', leftOn: null },
  records: [],
  leave: [],
  ...extra,
});

describe('tallyYear', () => {
  it('counts workdays from the hire date through today, skipping weekends and holidays', () => {
    const { totals } = tallyYear(input({ holidays: new Set(['2026-12-08']) }));
    // Mon 7 to Fri 11 December, less the Tuesday holiday.
    expect(totals.workdays).toBe(4);
  });

  it('counts a workday with no record and no leave as absent, but never today', () => {
    const { totals } = tallyYear(input({ records: [record('2026-12-07')] }));
    // 8, 9 and 10 are empty; today (11) is still open.
    expect(totals.absent).toBe(3);
    expect(totals.present).toBe(1);
  });

  it('charges approved leave to its type on workdays only, and not as absence', () => {
    const { totals } = tallyYear(
      input({
        leave: [
          { type: 'SICK', startDate: '2026-12-08', endDate: '2026-12-09' },
          { type: 'PERSONAL', startDate: '2026-12-10', endDate: '2026-12-13' },
        ],
      }),
    );
    expect(totals.sickLeave).toBe(2);
    // 12 and 13 are a weekend, and nothing past today is counted.
    expect(totals.personalLeave).toBe(2);
    expect(totals.annualLeave).toBe(0);
    expect(totals.absent).toBe(1);
  });

  it('flags late, short-hour and open days, and leaves today open', () => {
    const { totals } = tallyYear(
      input({
        records: [
          record('2026-12-07', { isLate: true, isShortHours: true }),
          record('2026-12-08', { hasCheckOut: false, workedMinutes: null }),
          record('2026-12-11', { hasCheckOut: false, workedMinutes: null }),
        ],
      }),
    );
    expect(totals).toMatchObject({ late: 1, shortHours: 1, missingCheckout: 1 });
    expect(totals.workedMinutes).toBe(480);
  });

  it('counts approved weekend work as overtime rather than presence', () => {
    const { totals } = tallyYear(
      input({
        records: [
          record('2026-12-05', { dayType: 'WEEKEND', overtimeStatus: 'APPROVED' }),
          record('2026-12-06', { dayType: 'WEEKEND', overtimeStatus: 'PENDING' }),
        ],
      }),
    );
    expect(totals.overtimeDays).toBe(1);
    expect(totals.present).toBe(0);
    expect(totals.workedMinutes).toBe(960);
  });

  it('stops expecting work after the employee left', () => {
    const { totals } = tallyYear(
      input({ tenure: { hireDate: '2026-12-07', leftOn: '2026-12-08' } }),
    );
    expect(totals.workdays).toBe(2);
    expect(totals.absent).toBe(2);
  });

  it('expects nothing in a year the employee had not joined', () => {
    const { totals } = tallyYear(input({ tenure: { hireDate: '2027-02-01', leftOn: null } }));
    expect(totals.workdays).toBe(0);
    expect(totals.absent).toBe(0);
  });

  it('counts a past year in full and splits it into twelve months', () => {
    const { totals, months } = tallyYear(
      input({
        year: 2025,
        tenure: { hireDate: '2024-01-01', leftOn: null },
        records: [record('2025-03-03'), record('2025-03-04', { isLate: true })],
      }),
    );
    // 2025 has 261 weekdays.
    expect(totals.workdays).toBe(261);
    expect(totals.absent).toBe(259);
    expect(months).toHaveLength(12);
    expect(months[2]).toMatchObject({ workdays: 21, present: 2, late: 1, absent: 19 });
    expect(months.reduce((sum, m) => sum + m.workdays, 0)).toBe(261);
  });
});
