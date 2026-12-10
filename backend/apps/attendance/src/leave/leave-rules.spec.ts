import { describe, expect, it } from 'vitest';
import {
  annualBalance,
  assertLeaveRange,
  datesBetween,
  isCancellable,
  overlaps,
  workingDays,
} from './leave-rules.js';

const codeOf = (fn: () => void) => {
  try {
    fn();
  } catch (err) {
    return (err as { getError(): { code: string } }).getError().code;
  }
  return null;
};

describe('datesBetween', () => {
  it('lists every date, both ends included, across a month boundary', () => {
    expect(datesBetween('2026-11-29', '2026-12-02')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
  });
});

describe('workingDays', () => {
  it('skips weekends and holidays', () => {
    // Fri 2026-12-04 .. Tue 2026-12-08, with Monday a holiday.
    expect(workingDays('2026-12-04', '2026-12-08', new Set(['2026-12-07']))).toEqual([
      '2026-12-04',
      '2026-12-08',
    ]);
  });
});

describe('assertLeaveRange', () => {
  const today = '2026-12-09';

  it('accepts a range in this year that starts within the last 30 days', () => {
    expect(codeOf(() => assertLeaveRange('2026-11-09', '2026-11-10', today))).toBeNull();
    expect(codeOf(() => assertLeaveRange('2026-12-21', '2026-12-24', today))).toBeNull();
  });

  it.each([
    ['an end before the start', '2026-12-10', '2026-12-09'],
    ['a start more than 30 days back', '2026-11-08', '2026-11-09'],
    ['a range across two years', '2026-12-30', '2027-01-02'],
    ['a range longer than 31 days', '2026-12-10', '2027-01-10'],
    ['a malformed date', '2026-12-1', '2026-12-10'],
  ])('refuses %s', (_label, start, end) => {
    expect(codeOf(() => assertLeaveRange(start, end, today))).toBe('VALIDATION');
  });
});

describe('overlaps', () => {
  it('counts shared end days as overlapping', () => {
    const a = { startDate: '2026-12-10', endDate: '2026-12-12' };
    expect(overlaps(a, { startDate: '2026-12-12', endDate: '2026-12-15' })).toBe(true);
    expect(overlaps(a, { startDate: '2026-12-13', endDate: '2026-12-15' })).toBe(false);
  });
});

describe('annualBalance', () => {
  it('takes approved and pending annual leave of that year, ignoring other types and years', () => {
    const balance = annualBalance(2026, 12, [
      { type: 'ANNUAL', status: 'APPROVED', startDate: '2026-03-02', days: 3 },
      { type: 'ANNUAL', status: 'PENDING', startDate: '2026-12-21', days: 2 },
      { type: 'ANNUAL', status: 'REJECTED', startDate: '2026-06-01', days: 5 },
      { type: 'ANNUAL', status: 'CANCELLED', startDate: '2026-07-01', days: 5 },
      { type: 'SICK', status: 'APPROVED', startDate: '2026-04-01', days: 2 },
      { type: 'ANNUAL', status: 'APPROVED', startDate: '2025-12-01', days: 4 },
    ]);
    expect(balance).toEqual({ year: 2026, allowance: 12, used: 3, pending: 2, remaining: 7 });
  });

  it("uses the employee's own allowance and never goes below zero", () => {
    const taken = [
      { type: 'ANNUAL' as const, status: 'APPROVED' as const, startDate: '2026-03-02', days: 10 },
    ];
    expect(annualBalance(2026, 15, taken)).toMatchObject({ allowance: 15, remaining: 5 });
    expect(annualBalance(2026, 6, taken)).toMatchObject({ allowance: 6, remaining: 0 });
  });
});

describe('isCancellable', () => {
  const today = '2026-12-09';

  it('lets a pending request be withdrawn at any time', () => {
    expect(isCancellable({ status: 'PENDING', startDate: '2026-12-01' }, today)).toBe(true);
  });

  it('lets approved leave be withdrawn only before it starts', () => {
    expect(isCancellable({ status: 'APPROVED', startDate: '2026-12-10' }, today)).toBe(true);
    expect(isCancellable({ status: 'APPROVED', startDate: '2026-12-09' }, today)).toBe(false);
  });

  it('leaves decided-against and withdrawn requests alone', () => {
    expect(isCancellable({ status: 'REJECTED', startDate: '2026-12-20' }, today)).toBe(false);
    expect(isCancellable({ status: 'CANCELLED', startDate: '2026-12-20' }, today)).toBe(false);
  });
});
