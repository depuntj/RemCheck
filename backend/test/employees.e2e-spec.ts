import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bootStack, type Stack } from './harness.js';

describe('gateway employees and master data', () => {
  let stack: Stack;
  let hr: string;
  let hrEmployeeId: string;
  let departmentId: string;
  let positionId: string;

  const as = (token: string) => ({
    get: (url: string) => stack.api().get(url).auth(token, { type: 'bearer' }),
    post: (url: string, body: object = {}) =>
      stack.api().post(url).auth(token, { type: 'bearer' }).send(body),
    patch: (url: string, body: object) =>
      stack.api().patch(url).auth(token, { type: 'bearer' }).send(body),
    delete: (url: string) => stack.api().delete(url).auth(token, { type: 'bearer' }),
  });

  const newHire = (overrides: object = {}) => ({
    employeeNumber: 'EMP-001',
    fullName: 'Sari Wulandari',
    email: 'sari@remcheck.test',
    departmentId,
    positionId,
    hireDate: '2026-01-05',
    password: 'Welcome123!',
    ...overrides,
  });

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    ({ employeeId: hrEmployeeId } = await stack.createUser({
      email: 'hr@remcheck.test',
      role: 'HR_ADMIN',
    }));
    hr = await stack.login('hr@remcheck.test');
    const department = await as(hr).post('/api/departments', { name: 'Finance', code: 'fin' });
    expect(department.status).toBe(201);
    departmentId = department.body.id;
    const position = await as(hr).post('/api/positions', { name: 'Accountant', departmentId });
    positionId = position.body.id;
    await as(hr)
      .post('/api/work-schedules', {
        name: 'Kantor',
        windowStart: 420,
        windowEnd: 1080,
        minWorkMinutes: 480,
        toleranceMinutes: 15,
        isDefault: true,
      })
      .expect(201);
  });

  it('onboards an employee who signs in and must change the password', async () => {
    const created = await as(hr).post('/api/employees', newHire()).expect(201);
    expect(created.body).toMatchObject({ fullName: 'Sari Wulandari', scheduleName: 'Kantor' });
    expect(created.body.password).toBeUndefined();
    const login = await stack
      .api()
      .post('/api/auth/login')
      .send({ email: 'sari@remcheck.test', password: 'Welcome123!' })
      .expect(200);
    expect(login.body.user).toMatchObject({
      employeeId: created.body.id,
      role: 'EMPLOYEE',
      mustChangePassword: true,
    });
  });

  it('leaves no employee behind when the login cannot be created', async () => {
    await stack.createUser({ email: 'taken@remcheck.test' });
    const res = await as(hr).post('/api/employees', newHire({ email: 'taken@remcheck.test' }));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
    const list = await as(hr).get('/api/employees').expect(200);
    expect(list.body.total).toBe(0);
  });

  it('keeps the login email in step with the employee record', async () => {
    const { body } = await as(hr).post('/api/employees', newHire()).expect(201);
    await as(hr).patch(`/api/employees/${body.id}`, { email: 'sari.w@remcheck.test' }).expect(200);
    await stack.login('sari.w@remcheck.test', 'Welcome123!');
  });

  it('removes an employee and locks their login', async () => {
    const { body } = await as(hr).post('/api/employees', newHire()).expect(201);
    await as(hr).delete(`/api/employees/${body.id}`).expect(204);
    const list = await as(hr).get('/api/employees').expect(200);
    expect(list.body.total).toBe(0);
    const login = await stack
      .api()
      .post('/api/auth/login')
      .send({ email: 'sari@remcheck.test', password: 'Welcome123!' })
      .expect(403);
    expect(login.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('keeps these routes to admins', async () => {
    await stack.createUser({ email: 'staff@remcheck.test' });
    const staff = await stack.login('staff@remcheck.test');
    for (const url of [
      '/api/employees',
      '/api/departments',
      '/api/positions',
      '/api/work-schedules',
    ]) {
      const res = await as(staff).get(url);
      expect(res.status, url).toBe(403);
    }
    await as(staff).post('/api/employees', newHire()).expect(403);
  });

  it('lets HR set an employee leave allowance, within limits', async () => {
    await stack.createUser({ email: 'staff@remcheck.test' });
    const staff = await stack.login('staff@remcheck.test');
    const { body } = await as(hr).post('/api/employees', newHire()).expect(201);
    const url = `/api/employees/${body.id}/leave-allowance`;
    const updated = await as(hr).patch(url, { days: 15 }).expect(200);
    expect(updated.body).toMatchObject({ id: body.id, annualLeaveDays: 15 });
    await as(hr).patch(url, { days: 61 }).expect(400);
    await as(staff).patch(url, { days: 30 }).expect(403);
  });

  it('leaves passwords, locks and roles to IT, even for HR', async () => {
    const { body } = await as(hr).post('/api/employees', newHire()).expect(201);
    const anyone = '00000000-0000-4000-8000-000000000001';
    const attempts = [
      as(hr).post(`/api/accounts/${anyone}/reset-password`, { password: 'Changed123!' }),
      as(hr).post(`/api/accounts/${anyone}/lock`),
      as(hr).patch(`/api/accounts/${anyone}/role`, { role: 'IT_ADMIN' }),
      as(hr).post(
        '/api/employees',
        newHire({ employeeNumber: 'EMP-002', email: 'boss@remcheck.test', role: 'HR_ADMIN' }),
      ),
    ];
    for (const res of await Promise.all(attempts)) {
      expect(res.status, `${res.request.method} ${res.request.url}`).toBe(403);
    }
    // Editing an employee can't carry a password or a role either.
    for (const change of [{ password: 'Changed123!' }, { role: 'IT_ADMIN' }]) {
      await as(hr).patch(`/api/employees/${body.id}`, change).expect(400);
    }
  });

  it('leaves admin accounts to IT, so HR cannot remove or rename one', async () => {
    const itAdmin = await stack.createUser({ email: 'it@remcheck.test', role: 'IT_ADMIN' });
    const it = await stack.login('it@remcheck.test');
    const { body: hire } = await as(hr).post('/api/employees', newHire()).expect(201);
    const { body: found } = await as(it).get('/api/accounts?search=sari').expect(200);
    await as(it)
      .patch(`/api/accounts/${found.items[0].userId}/role`, { role: 'HR_ADMIN' })
      .expect(200);

    await as(hr).delete(`/api/employees/${itAdmin.employeeId}`).expect(403);
    await stack.login('it@remcheck.test');
    await as(hr).patch(`/api/employees/${hire.id}`, { email: 'taken@remcheck.test' }).expect(403);
    const { body: unchanged } = await as(hr).get(`/api/employees/${hire.id}`).expect(200);
    expect(unchanged.email).toBe('sari@remcheck.test');

    await as(it).delete(`/api/employees/${hire.id}`).expect(204);
  });

  it('refuses to remove the employee record of whoever is asking', async () => {
    await as(hr).delete(`/api/employees/${hrEmployeeId}`).expect(403);
    await stack.login('hr@remcheck.test');
  });

  it('refuses to delete a department that is in use', async () => {
    await as(hr).post('/api/employees', newHire()).expect(201);
    const res = await as(hr).delete(`/api/departments/${departmentId}`).expect(409);
    expect(res.body.code).toBe('IN_USE');
  });

  it('validates the request body before it reaches a service', async () => {
    const res = await as(hr)
      .post('/api/employees', newHire({ hireDate: '05/01/2026', password: 'short' }))
      .expect(400);
    expect(res.body.code).toBe('VALIDATION');
    expect(res.body.details.problems.length).toBeGreaterThanOrEqual(2);
  });
});
