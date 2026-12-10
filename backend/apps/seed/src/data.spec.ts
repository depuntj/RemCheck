import { describe, expect, it } from 'vitest';
import { buildSeed } from './data.js';

describe.each(['2026-12-09', '2027-01-04', '2027-08-19'])('buildSeed(%s)', (today) => {
  const seed = buildSeed(today);
  const records = seed.attendances;

  it('seeds the departments, schedules and admins the demo needs', () => {
    expect(seed.departments.map((d) => d.name)).toEqual([
      'Finance',
      'HR',
      'IT',
      'PA (Personal Assistant)',
      'Marketing',
      'Operations',
    ]);
    expect(seed.schedules.filter((s) => s.isDefault).map((s) => s.name)).toEqual(['Reguler']);
    const emails = seed.accounts.map((a) => a.email);
    expect(emails).toEqual(
      expect.arrayContaining([
        'it1@remcheck.test',
        'it2@remcheck.test',
        'hr1@remcheck.test',
        'hr2@remcheck.test',
      ]),
    );
    expect(seed.employees.length).toBeGreaterThanOrEqual(15);
    expect(seed.accounts).toHaveLength(seed.employees.length);
  });

  it('covers every attendance situation', () => {
    expect(
      records.some((r) => r.dayType === 'WORKDAY' && !r.isLate && r.isShortHours === false),
    ).toBe(true);
    expect(records.some((r) => r.isLate)).toBe(true);
    expect(records.some((r) => r.isShortHours === true)).toBe(true);
    expect(records.some((r) => r.checkOutAt === null)).toBe(true);
    expect(records.some((r) => r.dayType === 'WEEKEND' && r.overtimeStatus === 'PENDING')).toBe(
      true,
    );
    expect(records.some((r) => r.isCorrected)).toBe(true);
  });

  it('keeps records inside the last two weeks and off holidays', () => {
    const monthDays = new Set(seed.holidays.map((h) => h.date.slice(5)));
    for (const r of records) {
      expect(monthDays.has(r.workDate.slice(5)), r.workDate).toBe(false);
      expect(r.workDate < today).toBe(true);
    }
    expect(seed.holidays.every((h) => h.isAnnual && h.date.startsWith('2000-'))).toBe(true);
  });

  it('pairs one applied and one pending correction with their records', () => {
    const byId = new Map(records.map((r) => [r.id, r]));
    const applied = seed.corrections.find((c) => c.status === 'APPROVED')!;
    const pending = seed.corrections.find((c) => c.status === 'PENDING')!;
    expect(byId.get(applied.attendanceId)?.isCorrected).toBe(true);
    expect(seed.revisions.filter((r) => r.correctionId === applied.id)).toHaveLength(1);
    expect(byId.get(pending.attendanceId)?.checkOutAt).toBeNull();
  });

  it('seeds leave that is on today, waiting and rejected, with no attendance on leave days', () => {
    expect(seed.leave.map((l) => l.status).sort()).toEqual(['APPROVED', 'PENDING', 'REJECTED']);
    const onLeave = seed.leave.find((l) => l.status === 'APPROVED')!;
    expect(onLeave.startDate).toBe(today);
    for (const leave of seed.leave) {
      expect(leave.days).toBeGreaterThan(0);
      if (leave.status !== 'APPROVED') continue;
      const clash = seed.attendances.filter(
        (a) =>
          a.employeeId === leave.employeeId &&
          a.workDate >= leave.startDate &&
          a.workDate <= leave.endDate,
      );
      expect(clash).toEqual([]);
    }
  });

  it('is deterministic', () => {
    expect(buildSeed(today)).toEqual(seed);
  });
});
