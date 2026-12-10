import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bootStack, type Stack } from './harness.js';

describe('gateway holidays', () => {
  let stack: Stack;
  let it_: string;
  let staff: string;

  const post = (token: string, body: object) =>
    stack.api().post('/api/holidays').auth(token, { type: 'bearer' }).send(body);

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    await stack.createUser({ email: 'it@remcheck.test', role: 'IT_ADMIN' });
    await stack.createUser({ email: 'staff@remcheck.test' });
    it_ = await stack.login('it@remcheck.test');
    staff = await stack.login('staff@remcheck.test');
  });

  it('lists the holidays of a year to any signed-in user', async () => {
    await post(it_, { date: '2026-12-25', name: 'Hari Raya Natal' }).expect(201);
    await post(it_, { date: '2027-01-01', name: 'Tahun Baru' }).expect(201);
    const res = await stack
      .api()
      .get('/api/holidays?year=2026')
      .auth(staff, { type: 'bearer' })
      .expect(200);
    expect(res.body).toEqual([expect.objectContaining({ date: '2026-12-25' })]);
  });

  it('repeats an annual holiday on its day and month in every year', async () => {
    const created = await post(it_, {
      date: '2026-08-17',
      name: 'Hari Kemerdekaan RI',
      annual: true,
    }).expect(201);
    expect(created.body).toMatchObject({ date: '2026-08-17', annual: true });

    const list = (year: number) =>
      stack.api().get(`/api/holidays?year=${year}`).auth(staff, { type: 'bearer' }).expect(200);
    for (const year of [2024, 2031]) {
      expect((await list(year)).body).toEqual([
        { id: created.body.id, date: `${year}-08-17`, name: 'Hari Kemerdekaan RI', annual: true },
      ]);
    }

    const again = await post(it_, { date: '2030-08-17', name: 'Lagi', annual: true }).expect(409);
    expect(again.body.code).toBe('CONFLICT');
    // A one-off on the same date can sit beside it, for a year that observes it differently.
    await post(it_, { date: '2027-08-17', name: 'HUT RI ke-82' }).expect(201);
    expect((await list(2027)).body.map((h: { annual: boolean }) => h.annual)).toEqual([
      false,
      true,
    ]);
  });

  it('counts an annual holiday as a day off in past years too', async () => {
    await post(it_, { date: '2030-12-25', name: 'Hari Raya Natal', annual: true }).expect(201);
    // Thursday 25 December 2025, a year before the holiday was entered.
    const res = await stack
      .api()
      .get('/api/attendance/dashboard?date=2025-12-25')
      .auth(it_, { type: 'bearer' })
      .expect(200);
    expect(res.body.dayType).toBe('HOLIDAY');
  });

  it('refuses a second holiday on the same date', async () => {
    await post(it_, { date: '2026-08-17', name: 'Hari Kemerdekaan' }).expect(201);
    const res = await post(it_, { date: '2026-08-17', name: 'Duplikat' }).expect(409);
    expect(res.body.code).toBe('CONFLICT');
  });

  it('keeps holiday changes to admins', async () => {
    const res = await post(staff, { date: '2026-08-17', name: 'Hari Kemerdekaan' }).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects a date that does not exist', async () => {
    await post(it_, { date: '2026-02-30', name: 'Tidak ada' }).expect(400);
  });
});
