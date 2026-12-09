import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkIn, seedOrg, signIn, wib, type Org, type Person } from './fixtures.js';
import { bootStack, type Stack } from './harness.js';

describe('overtime review', () => {
  let stack: Stack;
  let org: Org;
  let staff: Person;
  let lead: Person;
  let weekendRecord: string;

  const review = (token: string, attendanceId: string, body: object) =>
    stack
      .api()
      .post(`/api/overtime/${attendanceId}/review`)
      .auth(token, { type: 'bearer' })
      .send(body);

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
    lead = await org.hire('DX-002', 'lead@remcheck.test', { role: 'HR_ADMIN' });
    stack.setNow(wib('2026-12-12', '09:00'));
    weekendRecord = (await checkIn(stack, staff.token).expect(201)).body.id;
  });

  it('records the reviewer and time when HR approves weekend work', async () => {
    stack.setNow(wib('2026-12-14', '10:00'));
    const res = await review(lead.token, weekendRecord, {
      decision: 'APPROVED',
      note: 'Closing',
    }).expect(201);
    expect(res.body.status.overtime).toBe('APPROVED');
    expect(res.body.overtimeReview).toEqual({
      reviewedBy: lead.userId,
      reviewedAt: '2026-12-14T03:00:00.000Z',
      note: 'Closing',
    });
  });

  it('lists overtime by review status', async () => {
    const pending = await stack
      .api()
      .get('/api/overtime?status=PENDING')
      .auth(org.hr, { type: 'bearer' })
      .expect(200);
    expect(pending.body.items.map((r: { id: string }) => r.id)).toEqual([weekendRecord]);
    expect(pending.body.items[0].employee.employeeNumber).toBe('DX-001');
    await review(lead.token, weekendRecord, { decision: 'REJECTED' }).expect(201);
    const after = await stack
      .api()
      .get('/api/overtime?status=PENDING')
      .auth(org.hr, { type: 'bearer' })
      .expect(200);
    expect(after.body.total).toBe(0);
  });

  it('refuses a review of your own overtime', async () => {
    const own = (await checkIn(stack, lead.token).expect(201)).body.id;
    const res = await review(lead.token, own, { decision: 'APPROVED' }).expect(403);
    expect(res.body.code).toBe('SELF_APPROVAL');
  });

  it('refuses to review a workday record', async () => {
    stack.setNow(wib('2026-12-14', '08:00'));
    const workday = (await checkIn(stack, staff.token).expect(201)).body.id;
    const res = await review(lead.token, workday, { decision: 'APPROVED' }).expect(409);
    expect(res.body.code).toBe('CONFLICT');
  });

  it('lets a later review replace an earlier one', async () => {
    await review(lead.token, weekendRecord, { decision: 'APPROVED' }).expect(201);
    const it_ = await signIn(stack, 'it@remcheck.test', 'Password123!');
    const res = await review(it_.token, weekendRecord, {
      decision: 'REJECTED',
      note: 'No request',
    }).expect(201);
    expect(res.body.status.overtime).toBe('REJECTED');
    expect(res.body.overtimeReview).toMatchObject({ reviewedBy: it_.userId, note: 'No request' });
  });

  it('keeps overtime review to admins', async () => {
    await stack.api().get('/api/overtime').auth(staff.token, { type: 'bearer' }).expect(403);
    await review(staff.token, weekendRecord, { decision: 'APPROVED' }).expect(403);
  });

  it('accepts only a known decision', async () => {
    const res = await review(lead.token, weekendRecord, { decision: 'PENDING' }).expect(400);
    expect(res.body.code).toBe('VALIDATION');
  });
});
