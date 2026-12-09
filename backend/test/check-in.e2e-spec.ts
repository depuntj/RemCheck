import { readdir } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DataSource } from 'typeorm';
import { bootStack, type Stack } from './harness.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const JAKARTA = { lat: '-6.2088', lng: '106.8456', accuracyM: '25' };

/** 2026-12-09 is a Wednesday; times are WIB (UTC+7). */
const wib = (date: string, time: string) => `${date}T${time}:00+07:00`;

describe('check-in and check-out', () => {
  let stack: Stack;
  let staff: string;
  let relaxed: string;

  const send = (
    token: string,
    action: 'check-in' | 'check-out',
    fields: Record<string, string> = JAKARTA,
    photo: Buffer | null = JPEG,
  ) => {
    let req = stack.api().post(`/api/attendance/me/${action}`).auth(token, { type: 'bearer' });
    for (const [name, value] of Object.entries(fields)) req = req.field(name, value);
    return photo ? req.attach('photo', photo, 'selfie.jpg') : req;
  };

  const today = (token: string) =>
    stack.api().get('/api/attendance/me/today').auth(token, { type: 'bearer' });

  const photoFiles = async () =>
    (await readdir(stack.photoDir, { recursive: true, withFileTypes: true })).filter((e) =>
      e.isFile(),
    );

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    stack.setNow(wib('2026-12-09', '08:00'));
    await stack.createUser({ email: 'hr@remcheck.test', role: 'HR_ADMIN' });
    const hr = await stack.login('hr@remcheck.test');
    const admin = (url: string, body: object) =>
      stack.api().post(url).auth(hr, { type: 'bearer' }).send(body).expect(201);
    const department = await admin('/api/departments', { name: 'Finance', code: 'FIN' });
    const position = await admin('/api/positions', {
      name: 'Accountant',
      departmentId: department.body.id,
    });
    await admin('/api/work-schedules', {
      name: 'Fleksibel',
      windowStart: 7 * 60,
      windowEnd: 18 * 60,
      minWorkMinutes: 180,
      toleranceMinutes: 15,
      isDefault: true,
    });
    const hire = (n: number, email: string, locationRequired: boolean) =>
      admin('/api/employees', {
        employeeNumber: `EMP-00${n}`,
        fullName: email,
        email,
        departmentId: department.body.id,
        positionId: position.body.id,
        hireDate: '2026-01-05',
        locationRequired,
        password: 'Welcome123!',
      });
    await hire(1, 'staff@remcheck.test', true);
    await hire(2, 'relaxed@remcheck.test', false);
    staff = await stack.login('staff@remcheck.test', 'Welcome123!');
    relaxed = await stack.login('relaxed@remcheck.test', 'Welcome123!');
  });

  it('records a late check-in with a schedule snapshot', async () => {
    stack.setNow(wib('2026-12-09', '15:20'));
    const res = await send(staff, 'check-in').expect(201);
    expect(res.body).toMatchObject({
      workDate: '2026-12-09',
      dayType: 'WORKDAY',
      schedule: { windowStart: 420, windowEnd: 1080, minWorkMinutes: 180, toleranceMinutes: 15 },
      hasLocation: { checkIn: true, checkOut: false },
      status: { late: true, shortHours: null, overtime: null },
    });
    expect(res.body.checkIn.photoUrl).toBe(`/api/attendance/${res.body.id}/photos/in`);
    const view = await today(staff).expect(200);
    expect(view.body.state).toBe('CHECKED_IN');
  });

  it('closes the day on check-out and refuses a second check-in', async () => {
    stack.setNow(wib('2026-12-09', '15:20'));
    await send(staff, 'check-in').expect(201);
    stack.setNow(wib('2026-12-09', '18:25'));
    const out = await send(staff, 'check-out').expect(201);
    expect(out.body.status.shortHours).toBe(false);
    expect(out.body.workedMinutes).toBe(185);
    expect((await today(staff)).body.state).toBe('DONE');
    const again = await send(staff, 'check-in').expect(409);
    expect(again.body.code).toBe('ALREADY_CHECKED_IN');
  });

  it('flags short hours when checking out too early', async () => {
    stack.setNow(wib('2026-12-09', '15:20'));
    await send(staff, 'check-in').expect(201);
    stack.setNow(wib('2026-12-09', '18:15'));
    const out = await send(staff, 'check-out').expect(201);
    expect(out.body.status.shortHours).toBe(true);
  });

  it('lets only one of two simultaneous check-ins through', async () => {
    const results = await Promise.all([send(staff, 'check-in'), send(staff, 'check-in')]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const rows = await stack.services.attendance
      .get(DataSource)
      .query('SELECT COUNT(*) AS n FROM attendances');
    expect(Number(rows[0].n)).toBe(1);
    expect(await photoFiles()).toHaveLength(1);
  });

  it('requires a location only from employees who must share it', async () => {
    const missing = await send(staff, 'check-in', {}).expect(422);
    expect(missing.body.code).toBe('LOCATION_REQUIRED');
    const ok = await send(relaxed, 'check-in', {}).expect(201);
    expect(ok.body.hasLocation.checkIn).toBe(false);
  });

  it('rejects photos that are not images or are too large, writing nothing', async () => {
    const text = await send(staff, 'check-in', JAKARTA, Buffer.from('not a photo')).expect(400);
    expect(text.body.code).toBe('INVALID_PHOTO');
    const huge = Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024)]);
    const large = await send(staff, 'check-in', JAKARTA, huge).expect(413);
    expect(large.body.code).toBe('PHOTO_TOO_LARGE');
    const none = await send(staff, 'check-in', JAKARTA, null).expect(400);
    expect(none.body.code).toBe('INVALID_PHOTO');
    expect(await photoFiles()).toHaveLength(0);
  });

  it('shows a missing check-out once the day has passed', async () => {
    await send(staff, 'check-in').expect(201);
    stack.setNow(wib('2026-12-10', '08:00'));
    const out = await send(staff, 'check-out').expect(409);
    expect(out.body.code).toBe('NO_OPEN_ATTENDANCE');
    const history = await stack
      .api()
      .get('/api/attendance/me/history?from=2026-12-01&to=2026-12-10')
      .auth(staff, { type: 'bearer' })
      .expect(200);
    expect(history.body).toEqual([
      expect.objectContaining({
        workDate: '2026-12-09',
        status: expect.objectContaining({ missingCheckout: true }),
      }),
    ]);
  });

  it('marks weekend work as overtime awaiting review', async () => {
    stack.setNow(wib('2026-12-12', '10:00'));
    const res = await send(staff, 'check-in').expect(201);
    expect(res.body.dayType).toBe('WEEKEND');
    expect(res.body.status).toMatchObject({ late: false, overtime: 'PENDING' });
  });

  it('rejects fields the client may not set, such as the time', async () => {
    const res = await send(staff, 'check-in', {
      ...JAKARTA,
      checkInAt: '2026-12-09T07:00:00+07:00',
    }).expect(400);
    expect(res.body.code).toBe('VALIDATION');
  });
});
