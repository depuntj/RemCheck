import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkIn, seedOrg, wib, type Org, type Person } from './fixtures.js';
import { bootStack, type Stack } from './harness.js';

describe('yearly report', () => {
  let stack: Stack;
  let org: Org;
  let staff: Person;

  const as = (token: string) => ({
    get: (url: string) => stack.api().get(url).auth(token, { type: 'bearer' }),
    post: (url: string, body: object = {}) =>
      stack.api().post(url).auth(token, { type: 'bearer' }).send(body),
  });

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    stack.setNow(wib('2026-12-09', '09:00'));
    org = await seedOrg(stack);
    staff = await org.hire('DX-001', 'staff@remcheck.test');
  });

  it('tallies attendance, approved leave and unexplained absence for the year', async () => {
    const sick = await as(staff.token)
      .post('/api/leave', {
        type: 'SICK',
        startDate: '2026-12-07',
        endDate: '2026-12-08',
        reason: 'Demam tinggi, istirahat di rumah',
      })
      .expect(201);
    await as(org.hr).post(`/api/leave/${sick.body.id}/approve`).expect(200);
    await checkIn(stack, staff.token).expect(201);

    const res = await as(org.it).get('/api/reports/yearly?year=2026').expect(200);
    expect(res.body).toMatchObject({ year: 2026, through: '2026-12-09' });
    const row = res.body.rows.find(
      (r: { employee: { employeeNumber: string } }) => r.employee.employeeNumber === 'DX-001',
    );
    expect(row.months).toHaveLength(12);
    expect(row.totals).toMatchObject({ present: 1, sickLeave: 2, annualLeave: 0 });
    // Every past workday is accounted for; today is present.
    expect(row.totals.absent).toBe(row.totals.workdays - 3);
    expect(row.months[11]).toMatchObject({ present: 1, sickLeave: 2 });
  });

  it('exports the totals as CSV and keeps the report to admins', async () => {
    const csv = await as(org.hr).get('/api/reports/yearly.csv?year=2026').expect(200);
    expect(csv.headers['content-disposition']).toContain('laporan_tahunan_2026.csv');
    expect(csv.text).toContain('NIK,Nama,Departemen,Hari kerja');
    expect(csv.text).toContain('DX-001');

    const denied = await as(staff.token).get('/api/reports/yearly?year=2026').expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');
  });

  it('refuses a year that has not started', async () => {
    const res = await as(org.hr).get('/api/reports/yearly?year=2027').expect(400);
    expect(res.body.code).toBe('VALIDATION');
  });
});
