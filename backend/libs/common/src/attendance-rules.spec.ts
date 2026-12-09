import { describe, expect, it } from 'vitest';
import {
  classifyDay,
  isLate,
  isMissingCheckout,
  isShortHours,
  overtimeStatusFor,
  type Schedule,
} from './attendance-rules.js';

const hm = (h: number, m = 0) => h * 60 + m;

const flexible: Schedule = {
  windowStart: hm(7),
  windowEnd: hm(18),
  minWorkMinutes: 180,
  toleranceMinutes: 15,
};

describe('isLate', () => {
  it('accepts the latest start that still fits the minimum hours', () => {
    expect(isLate(hm(15), flexible, 'WORKDAY')).toBe(false);
  });

  it('accepts a start inside the tolerance, including its boundary', () => {
    expect(isLate(hm(15, 10), flexible, 'WORKDAY')).toBe(false);
    expect(isLate(hm(15, 15), flexible, 'WORKDAY')).toBe(false);
  });

  it('marks a start past the tolerance as late', () => {
    expect(isLate(hm(15, 16), flexible, 'WORKDAY')).toBe(true);
    expect(isLate(hm(15, 20), flexible, 'WORKDAY')).toBe(true);
  });

  it('never marks weekends or holidays as late', () => {
    expect(isLate(hm(23), flexible, 'WEEKEND')).toBe(false);
    expect(isLate(hm(23), flexible, 'HOLIDAY')).toBe(false);
  });
});

describe('isShortHours', () => {
  it('flags a day under the minimum', () => {
    expect(isShortHours(hm(9), hm(11), flexible, 'WORKDAY')).toBe(true);
  });

  it('accepts a check-out past the window end', () => {
    expect(isShortHours(hm(15), hm(18, 15), flexible, 'WORKDAY')).toBe(false);
  });

  it('counts hours from the window start when checking in early', () => {
    expect(isShortHours(hm(6, 30), hm(9, 45), flexible, 'WORKDAY')).toBe(true);
    expect(isShortHours(hm(6, 30), hm(10), flexible, 'WORKDAY')).toBe(false);
  });

  it('never flags weekends or holidays', () => {
    expect(isShortHours(hm(9), hm(10), flexible, 'HOLIDAY')).toBe(false);
    expect(isShortHours(hm(9), hm(10), flexible, 'WEEKEND')).toBe(false);
  });
});

describe('classifyDay', () => {
  it('classifies weekdays, weekends and holidays', () => {
    expect(classifyDay('2026-12-09', new Set())).toBe('WORKDAY');
    expect(classifyDay('2026-12-12', new Set())).toBe('WEEKEND');
    expect(classifyDay('2026-12-13', new Set())).toBe('WEEKEND');
    expect(classifyDay('2026-12-25', new Set(['2026-12-25']))).toBe('HOLIDAY');
  });

  it('treats a holiday on a weekend as a holiday', () => {
    expect(classifyDay('2026-12-12', new Set(['2026-12-12']))).toBe('HOLIDAY');
  });
});

describe('isMissingCheckout', () => {
  it('is missing only once the day has passed without a check-out', () => {
    expect(isMissingCheckout('2026-12-08', null, '2026-12-09')).toBe(true);
    expect(isMissingCheckout('2026-12-09', null, '2026-12-09')).toBe(false);
    expect(isMissingCheckout('2026-12-08', new Date(), '2026-12-09')).toBe(false);
  });
});

describe('overtimeStatusFor', () => {
  it('queues days off for review and leaves workdays alone', () => {
    expect(overtimeStatusFor('WEEKEND')).toBe('PENDING');
    expect(overtimeStatusFor('HOLIDAY')).toBe('PENDING');
    expect(overtimeStatusFor('WORKDAY')).toBeNull();
  });
});
