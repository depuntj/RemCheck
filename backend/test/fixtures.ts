import { expect } from 'vitest';
import type { Role } from '@remcheck/contracts';
import type { Stack } from './harness.js';

export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
export const JAKARTA = { lat: '-6.2088', lng: '106.8456', accuracyM: '25' };
export const PASSWORD = 'Welcome123!';

/** An ISO instant for a WIB wall-clock time. */
export const wib = (date: string, time: string) => `${date}T${time}:00+07:00`;

export interface Person {
  id: string;
  userId: string;
  token: string;
}

export interface Org {
  hr: string;
  it: string;
  hrUserId: string;
  itUserId: string;
  departmentId: string;
  positionId: string;
  hire(
    employeeNumber: string,
    email: string,
    options?: { locationRequired?: boolean; role?: Role },
  ): Promise<Person>;
}

/**
 * Signs in by email and returns the session's user id with its token.
 * Each call uses the test's own rate-limit budget, so keep sign-ins per test low.
 */
export async function signIn(stack: Stack, email: string, password = PASSWORD) {
  const res = await stack.api().post('/api/auth/login').send({ email, password });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  const userId = res.body.user.userId as string;
  if (!res.body.user.mustChangePassword) return { userId, token: res.body.accessToken as string };
  // A first sign-in must replace the temporary password before anything else works.
  const changed = await stack
    .api()
    .post('/api/auth/change-password')
    .auth(res.body.accessToken, { type: 'bearer' })
    .send({ currentPassword: password, newPassword: password });
  expect(changed.status, JSON.stringify(changed.body)).toBe(200);
  return { userId, token: changed.body.accessToken as string };
}

/** An HR admin and an IT admin, one department and position, and a default schedule. */
export async function seedOrg(
  stack: Stack,
  schedule = { windowStart: 420, windowEnd: 1080, minWorkMinutes: 180, toleranceMinutes: 15 },
): Promise<Org> {
  await stack.createUser({ email: 'hr@remcheck.test', role: 'HR_ADMIN' });
  await stack.createUser({ email: 'it@remcheck.test', role: 'IT_ADMIN' });
  const { token: hr, userId: hrUserId } = await signIn(stack, 'hr@remcheck.test', 'Password123!');
  const { token: it, userId: itUserId } = await signIn(stack, 'it@remcheck.test', 'Password123!');
  const post = async (token: string, url: string, body: object) => {
    const res = await stack.api().post(url).auth(token, { type: 'bearer' }).send(body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body as { id: string };
  };
  const department = await post(hr, '/api/departments', { name: 'Finance', code: 'FIN' });
  const position = await post(hr, '/api/positions', {
    name: 'Accountant',
    departmentId: department.id,
  });
  await post(hr, '/api/work-schedules', { name: 'Kantor', isDefault: true, ...schedule });
  return {
    hr,
    it,
    hrUserId,
    itUserId,
    departmentId: department.id,
    positionId: position.id,
    async hire(employeeNumber, email, { locationRequired = true, role } = {}) {
      // Only IT admins may hand out admin roles.
      const employee = await post(role && role !== 'EMPLOYEE' ? it : hr, '/api/employees', {
        employeeNumber,
        fullName: email.split('@')[0],
        email,
        departmentId: department.id,
        positionId: position.id,
        hireDate: '2026-01-05',
        locationRequired,
        password: PASSWORD,
        ...(role ? { role } : {}),
      });
      return { id: employee.id, ...(await signIn(stack, email)) };
    },
  };
}

export function checkIn(stack: Stack, token: string, fields: Record<string, string> = JAKARTA) {
  let req = stack.api().post('/api/attendance/me/check-in').auth(token, { type: 'bearer' });
  for (const [name, value] of Object.entries(fields)) req = req.field(name, value);
  return req.attach('photo', JPEG, 'selfie.jpg');
}

export function checkOut(stack: Stack, token: string, fields: Record<string, string> = JAKARTA) {
  let req = stack.api().post('/api/attendance/me/check-out').auth(token, { type: 'bearer' });
  for (const [name, value] of Object.entries(fields)) req = req.field(name, value);
  return req.attach('photo', JPEG, 'selfie.jpg');
}
