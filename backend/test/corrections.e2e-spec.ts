import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DataSource } from 'typeorm';
import { checkIn, seedOrg, wib, type Org, type Person } from './fixtures.js';
import { bootStack, type Stack } from './harness.js';

describe('two-person corrections', () => {
  let stack: Stack;
  let org: Org;
  let staff: Person;
  let record: string;

  const as = (token: string) => ({
    get: (url: string) => stack.api().get(url).auth(token, { type: 'bearer' }),
    post: (url: string, body: object = {}) =>
      stack.api().post(url).auth(token, { type: 'bearer' }).send(body),
  });

  const request = (token: string, body: object = {}) =>
    as(token).post('/api/corrections', {
      attendanceId: record,
      reason: 'Lupa absen pulang karena listrik padam',
      proposedCheckOutAt: wib('2026-12-08', '17:00'),
      ...body,
    });

  const revisionCount = async () => {
    const rows = await stack.services.attendance
      .get(DataSource)
      .query('SELECT COUNT(*) AS n FROM attendance_revisions');
    return Number(rows[0].n);
  };

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    org = await seedOrg(stack);
    staff = await org.hire('DX-001', 'staff@remcheck.test');
    stack.setNow(wib('2026-12-08', '08:00'));
    record = (await checkIn(stack, staff.token).expect(201)).body.id;
    stack.setNow(wib('2026-12-09', '09:00'));
  });

  it('fixes a missing check-out once HR and IT both approve', async () => {
    const created = await request(staff.token).expect(201);
    expect(created.body).toMatchObject({ status: 'PENDING', awaiting: ['HR', 'IT'] });
    expect((await as(org.hr).get('/api/corrections/pending-count')).body).toEqual({ count: 1 });

    const half = await as(org.hr).post(`/api/corrections/${created.body.id}/approve`).expect(200);
    expect(half.body).toMatchObject({ status: 'PENDING', awaiting: ['IT'] });
    expect((await as(org.hr).get('/api/corrections/pending-count')).body).toEqual({ count: 0 });
    expect((await as(org.it).get('/api/corrections/pending-count')).body).toEqual({ count: 1 });

    const done = await as(org.it).post(`/api/corrections/${created.body.id}/approve`).expect(200);
    expect(done.body.status).toBe('APPROVED');
    expect(done.body.appliedAt).toBeTruthy();

    const detail = await as(staff.token).get(`/api/attendance/${record}`).expect(200);
    expect(detail.body.checkOut.at).toBe('2026-12-08T10:00:00.000Z');
    expect(detail.body.status).toMatchObject({ corrected: true, missingCheckout: false });
    expect(detail.body.revisions).toEqual([
      expect.objectContaining({
        field: 'check_out_at',
        oldValue: null,
        newValue: '2026-12-08T10:00:00.000Z',
      }),
    ]);
    const mine = await as(staff.token).get('/api/corrections/mine').expect(200);
    expect(mine.body.map((c: { status: string }) => c.status)).toEqual(['APPROVED']);
  });

  it('counts the opener as their side and refuses a second approval from it', async () => {
    const opened = await request(org.it).expect(201);
    expect(opened.body).toMatchObject({ itApprovedBy: org.itUserId, awaiting: ['HR'] });
    const again = await as(org.it).post(`/api/corrections/${opened.body.id}/approve`).expect(409);
    expect(again.body.code).toBe('SIDE_ALREADY_APPROVED');
    const done = await as(org.hr).post(`/api/corrections/${opened.body.id}/approve`).expect(200);
    expect(done.body.status).toBe('APPROVED');
  });

  it('keeps admins from approving their own attendance', async () => {
    const lead = await org.hire('DX-002', 'lead@remcheck.test', { role: 'HR_ADMIN' });
    stack.setNow(wib('2026-12-08', '08:30'));
    record = (await checkIn(stack, lead.token).expect(201)).body.id;
    stack.setNow(wib('2026-12-09', '09:00'));
    const own = await request(lead.token).expect(201);
    expect(own.body.awaiting).toEqual(['HR', 'IT']);
    const self = await as(lead.token).post(`/api/corrections/${own.body.id}/approve`).expect(403);
    expect(self.body.code).toBe('SELF_APPROVAL');
    await as(org.hr).post(`/api/corrections/${own.body.id}/approve`).expect(200);
    const done = await as(org.it).post(`/api/corrections/${own.body.id}/approve`).expect(200);
    expect(done.body.status).toBe('APPROVED');
  });

  it('allows one open correction per record', async () => {
    await request(staff.token).expect(201);
    const second = await request(staff.token).expect(409);
    expect(second.body.code).toBe('CORRECTION_OPEN');
  });

  it('only corrects the last 30 days, on the record date', async () => {
    const wrongDay = await request(staff.token, {
      proposedCheckOutAt: wib('2026-12-09', '17:00'),
    }).expect(400);
    expect(wrongDay.body.code).toBe('VALIDATION');
    stack.setNow(wib('2027-01-08', '09:00'));
    const old = await request(staff.token).expect(422);
    expect(old.body.code).toBe('CORRECTION_NOT_ALLOWED');
  });

  it('voids an approval whose approver lost their role', async () => {
    const created = await request(staff.token).expect(201);
    await as(org.hr).post(`/api/corrections/${created.body.id}/approve`).expect(200);
    await stack
      .api()
      .patch(`/api/accounts/${org.hrUserId}/role`)
      .auth(org.it, { type: 'bearer' })
      .send({ role: 'EMPLOYEE' })
      .expect(200);
    const res = await as(org.it).post(`/api/corrections/${created.body.id}/approve`).expect(200);
    expect(res.body).toMatchObject({ status: 'PENDING', hrApprovedBy: null, awaiting: ['HR'] });
    const detail = await as(org.it).get(`/api/attendance/${record}`).expect(200);
    expect(detail.body.checkOut).toBeNull();
  });

  it('applies once when both sides approve at the same moment', async () => {
    const created = await request(staff.token).expect(201);
    const url = `/api/corrections/${created.body.id}/approve`;
    const results = await Promise.all([as(org.hr).post(url), as(org.it).post(url)]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(await revisionCount()).toBe(1);
  });

  it('stops a correction when either side rejects it', async () => {
    const created = await request(staff.token).expect(201);
    const res = await as(org.it)
      .post(`/api/corrections/${created.body.id}/reject`, { note: 'Tidak ada bukti' })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'REJECTED', rejectionNote: 'Tidak ada bukti' });
    expect(await revisionCount()).toBe(0);
  });

  it('hides other people’s records from an employee', async () => {
    const other = await org.hire('DX-003', 'other@remcheck.test');
    const res = await request(other.token).expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
