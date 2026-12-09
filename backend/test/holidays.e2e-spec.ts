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
