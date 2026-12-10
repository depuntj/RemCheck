import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, wibDate } from '@remcheck/common';
import type { AuditEntryDto } from '@remcheck/contracts';
import { bootStack, type Stack } from './harness.js';

describe('gateway audit log', () => {
  let stack: Stack;
  let it_: string;
  let hr: string;
  let staff: string;
  let staffUserId: string;

  const auditLog = (token: string, query = '') =>
    stack.api().get(`/api/audit-logs${query}`).auth(token, { type: 'bearer' });

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    await stack.createUser({ email: 'it@remcheck.test', role: 'IT_ADMIN' });
    await stack.createUser({ email: 'hr@remcheck.test', role: 'HR_ADMIN' });
    ({ userId: staffUserId } = await stack.createUser({ email: 'staff@remcheck.test' }));
    it_ = await stack.login('it@remcheck.test');
    hr = await stack.login('hr@remcheck.test');
    staff = await stack.login('staff@remcheck.test');
  });

  async function someHistory() {
    await stack
      .api()
      .post(`/api/accounts/${staffUserId}/lock`)
      .auth(hr, { type: 'bearer' })
      .expect(403);
    await stack
      .api()
      .post('/api/departments')
      .auth(hr, { type: 'bearer' })
      .send({ name: 'Finance', code: 'FIN' })
      .expect(201);
    await stack
      .api()
      .post('/api/auth/login')
      .send({ email: 'staff@remcheck.test', password: 'Wrong-guess1' })
      .expect(401);
    await stack
      .api()
      .post(`/api/accounts/${staffUserId}/lock`)
      .auth(it_, { type: 'bearer' })
      .expect(200);
  }

  it('records who changed what, including what was refused', async () => {
    await someHistory();
    const res = await auditLog(it_).expect(200);
    const items = res.body.items as AuditEntryDto[];
    // Three sign-ins in setup, then the four calls above; reads are not logged.
    expect(res.body.total).toBe(7);
    expect(items.slice(0, 4)).toMatchObject([
      {
        action: 'account.lock',
        actorEmail: 'it@remcheck.test',
        actorRole: 'IT_ADMIN',
        targetId: staffUserId,
        targetLabel: 'staff@remcheck.test',
        outcome: 'SUCCESS',
        statusCode: 200,
      },
      {
        action: 'auth.login',
        actorEmail: 'staff@remcheck.test',
        outcome: 'REJECTED',
        statusCode: 401,
        errorCode: 'INVALID_CREDENTIALS',
      },
      {
        action: 'department.create',
        actorRole: 'HR_ADMIN',
        targetLabel: 'Finance',
        outcome: 'SUCCESS',
        statusCode: 201,
      },
      {
        action: 'account.lock',
        actorEmail: 'hr@remcheck.test',
        targetId: staffUserId,
        outcome: 'REJECTED',
        statusCode: 403,
        errorCode: 'FORBIDDEN',
      },
    ]);
    expect(items[0].ip).toMatch(/^10\.0\./);
    expect(JSON.stringify(res.body)).not.toMatch(/Wrong-guess1|Password123!/);
  });

  it('filters by date, action, outcome and actor', async () => {
    await someHistory();
    const today = wibDate(new Date());
    const count = async (query: string) => (await auditLog(it_, query).expect(200)).body.total;
    expect(await count('?action=auth.login&outcome=REJECTED')).toBe(1);
    expect(await count('?search=hr%40remcheck')).toBe(3);
    expect(await count(`?from=${today}&to=${today}`)).toBe(7);
    expect(await count(`?to=${addDays(today, -1)}`)).toBe(0);
    await auditLog(it_, '?action=nonsense').expect(400);
  });

  it('is for IT admins only, and cannot be changed by anyone', async () => {
    await auditLog(hr).expect(403);
    await auditLog(staff).expect(403);
    const entries = (await auditLog(it_).expect(200)).body.items as AuditEntryDto[];
    const id = entries[0].id;
    await stack.api().delete(`/api/audit-logs/${id}`).auth(it_, { type: 'bearer' }).expect(404);
    await stack.api().patch(`/api/audit-logs/${id}`).auth(it_, { type: 'bearer' }).expect(404);
  });
});
