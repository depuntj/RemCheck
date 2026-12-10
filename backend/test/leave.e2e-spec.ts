import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkIn, seedOrg, wib, type Org, type Person } from './fixtures.js';
import { bootStack, type Stack } from './harness.js';

describe('leave requests', () => {
  let stack: Stack;
  let org: Org;
  let staff: Person;

  const as = (token: string) => ({
    get: (url: string) => stack.api().get(url).auth(token, { type: 'bearer' }),
    post: (url: string, body: object = {}) =>
      stack.api().post(url).auth(token, { type: 'bearer' }).send(body),
  });

  // Mon 14 .. Wed 16 December 2026: three working days.
  const request = (token: string, body: object = {}) =>
    as(token).post('/api/leave', {
      type: 'ANNUAL',
      startDate: '2026-12-14',
      endDate: '2026-12-16',
      reason: 'Pulang kampung untuk acara keluarga',
      ...body,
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

  it('counts working days and charges approved annual leave to the allowance', async () => {
    const created = await request(staff.token).expect(201);
    expect(created.body).toMatchObject({ status: 'PENDING', days: 3, canCancel: true });

    const waiting = await as(staff.token).get('/api/leave/mine').expect(200);
    expect(waiting.body.balance).toEqual({
      year: 2026,
      allowance: 12,
      used: 0,
      pending: 3,
      remaining: 9,
    });
    expect((await as(org.hr).get('/api/leave/pending-count')).body).toEqual({ count: 1 });

    const approved = await as(org.hr)
      .post(`/api/leave/${created.body.id}/approve`, { note: 'Selamat berlibur' })
      .expect(200);
    expect(approved.body).toMatchObject({
      status: 'APPROVED',
      decidedBy: org.hrUserId,
      decisionNote: 'Selamat berlibur',
    });
    const after = await as(staff.token).get('/api/leave/mine').expect(200);
    expect(after.body.balance).toMatchObject({ used: 3, pending: 0, remaining: 9 });
  });

  it('lets only HR decide, and never on their own leave', async () => {
    const created = await request(staff.token).expect(201);
    const byIt = await as(org.it).post(`/api/leave/${created.body.id}/approve`);
    expect(byIt.status).toBe(403);
    expect((await as(org.it).get('/api/leave/pending-count')).body).toEqual({ count: 0 });
    // IT admins can still see the list.
    expect((await as(org.it).get('/api/leave').expect(200)).body).toHaveLength(1);

    const hr2 = await org.hire('DX-002', 'hr2@remcheck.test', { role: 'HR_ADMIN' });
    const own = await request(hr2.token).expect(201);
    expect(own.body.canDecide).toBe(false);
    const self = await as(hr2.token).post(`/api/leave/${own.body.id}/approve`);
    expect(self.body.code).toBe('SELF_APPROVAL');
    await as(org.hr).post(`/api/leave/${own.body.id}/approve`).expect(200);
  });

  it('needs a note to reject, and a decided request cannot be decided again', async () => {
    const created = await request(staff.token).expect(201);
    await as(org.hr).post(`/api/leave/${created.body.id}/reject`, {}).expect(400);
    await as(org.hr)
      .post(`/api/leave/${created.body.id}/reject`, { note: 'Tutup buku akhir tahun' })
      .expect(200);
    const again = await as(org.hr).post(`/api/leave/${created.body.id}/approve`);
    expect(again.body.code).toBe('NOT_PENDING');
  });

  it('closes check-in and keeps the person off the missing list while on leave', async () => {
    const created = await request(staff.token, {
      startDate: '2026-12-09',
      endDate: '2026-12-09',
    }).expect(201);
    await as(org.hr).post(`/api/leave/${created.body.id}/approve`).expect(200);

    const today = await as(staff.token).get('/api/attendance/me/today').expect(200);
    expect(today.body.leave).toMatchObject({ id: created.body.id, type: 'ANNUAL' });
    const blocked = await checkIn(stack, staff.token);
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('ON_LEAVE');

    const dashboard = await as(org.hr).get('/api/attendance/dashboard').expect(200);
    expect(dashboard.body.onLeave.map((p: { id: string }) => p.id)).toEqual([staff.id]);
    expect(dashboard.body.notCheckedIn.map((p: { id: string }) => p.id)).not.toContain(staff.id);
  });

  it('refuses leave over existing leave, over worked days, or beyond the allowance', async () => {
    await request(staff.token).expect(201);
    const overlap = await request(staff.token, { startDate: '2026-12-16', endDate: '2026-12-17' });
    expect(overlap.body.code).toBe('LEAVE_OVERLAP');

    await checkIn(stack, staff.token).expect(201);
    const worked = await request(staff.token, {
      type: 'SICK',
      startDate: '2026-12-09',
      endDate: '2026-12-09',
    });
    expect(worked.status).toBe(409);
    expect(worked.body.details).toEqual({ dates: ['2026-12-09'] });

    // 3 of 12 days are held; Fri 18 .. Thu 31 December is 10 working days with no holidays set.
    const tooMuch = await request(staff.token, { startDate: '2026-12-18', endDate: '2026-12-31' });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body).toMatchObject({ code: 'LEAVE_QUOTA_EXCEEDED', details: { remaining: 9 } });

    // Sick leave does not use the annual allowance.
    await request(staff.token, {
      type: 'SICK',
      startDate: '2026-12-18',
      endDate: '2026-12-31',
    }).expect(201);
  });

  it('charges leave against the allowance HR set for the employee', async () => {
    const patch = (annualLeaveDays: number) =>
      stack
        .api()
        .patch(`/api/employees/${staff.id}/leave-allowance`)
        .auth(org.hr, { type: 'bearer' })
        .send({ days: annualLeaveDays });
    await patch(61).expect(400);
    const updated = await patch(2).expect(200);
    expect(updated.body.annualLeaveDays).toBe(2);

    const mine = await as(staff.token).get('/api/leave/mine').expect(200);
    expect(mine.body.balance).toMatchObject({ allowance: 2, remaining: 2 });
    // Mon 14 .. Wed 16 December is three working days, one more than allowed.
    const tooMuch = await request(staff.token);
    expect(tooMuch.body).toMatchObject({ code: 'LEAVE_QUOTA_EXCEEDED', details: { remaining: 2 } });

    await patch(20).expect(200);
    await request(staff.token).expect(201);
    const after = await as(staff.token).get('/api/leave/mine').expect(200);
    expect(after.body.balance).toMatchObject({ allowance: 20, pending: 3, remaining: 17 });
  });

  it('refuses a range with no working day', async () => {
    const weekend = await request(staff.token, { startDate: '2026-12-12', endDate: '2026-12-13' });
    expect(weekend.status).toBe(400);
  });

  it('can be withdrawn while waiting or before it starts, but not once taken', async () => {
    const waiting = await request(staff.token).expect(201);
    const withdrawn = await as(staff.token)
      .post(`/api/leave/${waiting.body.id}/cancel`)
      .expect(200);
    expect(withdrawn.body.status).toBe('CANCELLED');

    const started = await request(staff.token, {
      type: 'SICK',
      startDate: '2026-12-08',
      endDate: '2026-12-08',
    }).expect(201);
    await as(org.hr).post(`/api/leave/${started.body.id}/approve`).expect(200);
    const late = await as(staff.token).post(`/api/leave/${started.body.id}/cancel`);
    expect(late.status).toBe(409);

    // Someone else's request reads as missing.
    const other = await as(org.hr).post(`/api/leave/${waiting.body.id}/cancel`);
    expect(other.status).toBe(404);
  });
});
