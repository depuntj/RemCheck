import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bootStack, type Stack } from './harness.js';

describe('gateway auth', () => {
  let stack: Stack;

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    await stack.createUser({ email: 'staff@remcheck.test' });
    await stack.createUser({ email: 'hr@remcheck.test', role: 'HR_ADMIN' });
  });

  it('signs in and sets a locked-down refresh cookie', async () => {
    const res = await stack
      .api()
      .post('/api/auth/login')
      .send({ email: 'staff@remcheck.test', password: 'Password123!' })
      .expect(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.role).toBe('EMPLOYEE');
    expect(res.body.refreshToken).toBeUndefined();
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/refresh_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/auth/);
  });

  it('refreshes the session from the cookie', async () => {
    const login = await stack
      .api()
      .post('/api/auth/login')
      .send({ email: 'staff@remcheck.test', password: 'Password123!' });
    const cookie = login.headers['set-cookie'];
    const res = await stack.api().post('/api/auth/refresh').set('Cookie', cookie).expect(200);
    expect(res.body.accessToken).toBeTruthy();
  });

  it('answers a visitor with no session cookie with no content rather than an error', async () => {
    await stack.api().post('/api/auth/refresh').expect(204);
  });

  it('still refuses a refresh cookie that is not a live session', async () => {
    const res = await stack
      .api()
      .post('/api/auth/refresh')
      .set('Cookie', 'refresh_token=not-a-session')
      .expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('answers wrong credentials with a stable error body', async () => {
    const res = await stack
      .api()
      .post('/api/auth/login')
      .send({ email: 'staff@remcheck.test', password: 'nope' })
      .expect(401);
    expect(res.body).toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('requires a token on protected routes', async () => {
    const res = await stack.api().get('/api/auth/me').expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('returns the signed-in user', async () => {
    const token = await stack.login('staff@remcheck.test');
    const res = await stack.api().get('/api/auth/me').auth(token, { type: 'bearer' }).expect(200);
    expect(res.body.email).toBe('staff@remcheck.test');
  });

  it('keeps account management to IT admins', async () => {
    const token = await stack.login('hr@remcheck.test');
    const res = await stack.api().get('/api/accounts').auth(token, { type: 'bearer' }).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects unknown body fields', async () => {
    const res = await stack
      .api()
      .post('/api/auth/login')
      .send({ email: 'staff@remcheck.test', password: 'x', role: 'IT_ADMIN' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION');
  });

  it('rate-limits repeated sign-in attempts', async () => {
    const attempt = () =>
      stack.api().post('/api/auth/login').send({ email: 'ghost@remcheck.test', password: 'x' });
    for (let i = 0; i < 10; i += 1) await attempt();
    const res = await attempt().expect(429);
    expect(res.body.code).toBe('RATE_LIMITED');
  });

  it('reports health without a token', async () => {
    await stack.api().get('/api/health').expect(200, { status: 'ok' });
  });
});
