import { describe, expect, it } from 'vitest';
import { classifyMonth, type MonthInput } from './employee-month.js';

const input = (extra: Partial<MonthInput<string>> = {}): MonthInput<string> => ({
  month: '2026-12',
  today: '2026-12-10',
  holidays: new Map(),
  tenure: { hireDate: '2026-01-05', leftOn: null },
  records: new Map(),
  leave: [],
  ...extra,
});

const kinds = (extra: Partial<MonthInput<string>> = {}) =>
  Object.fromEntries(classifyMonth(input(extra)).map((day) => [day.date, day.kind]));

describe('classifyMonth', () => {
  it('lists every day of the month in order', () => {
    const days = classifyMonth(input());
    expect(days).toHaveLength(31);
    expect(days[0].date).toBe('2026-12-01');
    expect(days[30].date).toBe('2026-12-31');
  });

  it('marks past empty workdays absent, and today and later as upcoming', () => {
    const k = kinds();
    expect(k['2026-12-09']).toBe('ABSENT');
    expect(k['2026-12-10']).toBe('UPCOMING');
    expect(k['2026-12-11']).toBe('UPCOMING');
  });

  it('keeps weekends and named holidays apart from absence', () => {
    const days = classifyMonth(input({ holidays: new Map([['2026-12-08', 'Hari Raya']]) }));
    const byDate = Object.fromEntries(days.map((day) => [day.date, day]));
    // 5 and 6 December 2026 are a Saturday and a Sunday.
    expect(byDate['2026-12-05'].kind).toBe('WEEKEND');
    expect(byDate['2026-12-06'].kind).toBe('WEEKEND');
    expect(byDate['2026-12-08']).toMatchObject({ kind: 'HOLIDAY', holiday: 'Hari Raya' });
  });

  it('shows attendance on any day, weekend work included', () => {
    const records = new Map([
      ['2026-12-07', 'monday'],
      ['2026-12-06', 'sunday'],
    ]);
    const days = Object.fromEntries(classifyMonth(input({ records })).map((d) => [d.date, d]));
    expect(days['2026-12-07']).toMatchObject({ kind: 'PRESENT', attendance: 'monday' });
    expect(days['2026-12-06']).toMatchObject({ kind: 'PRESENT', attendance: 'sunday' });
  });

  it('covers workdays with approved leave, but not weekends inside the span', () => {
    const days = Object.fromEntries(
      classifyMonth(
        input({ leave: [{ type: 'SICK', startDate: '2026-12-04', endDate: '2026-12-07' }] }),
      ).map((d) => [d.date, d]),
    );
    expect(days['2026-12-04']).toMatchObject({ kind: 'LEAVE', leaveType: 'SICK' });
    expect(days['2026-12-05'].kind).toBe('WEEKEND');
    expect(days['2026-12-07']).toMatchObject({ kind: 'LEAVE', leaveType: 'SICK' });
  });

  it('marks days before the hire date and after leaving as not employed', () => {
    const k = kinds({ tenure: { hireDate: '2026-12-03', leftOn: '2026-12-08' } });
    expect(k['2026-12-02']).toBe('NOT_EMPLOYED');
    expect(k['2026-12-03']).toBe('ABSENT');
    expect(k['2026-12-08']).toBe('ABSENT');
    expect(k['2026-12-09']).toBe('NOT_EMPLOYED');
  });
});
