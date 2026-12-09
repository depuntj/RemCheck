import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkIn, seedOrg, wib, type Org, type Person } from './fixtures.js';
import { bootStack, type Stack } from './harness.js';

/** Office hours 07:00–18:00, eight hours, so a check-in after 10:15 is late. */
const OFFICE = { windowStart: 420, windowEnd: 1080, minWorkMinutes: 480, toleranceMinutes: 15 };

describe('admin attendance views', () => {
  let stack: Stack;
  let org: Org;
  let ani: Person;
  let budi: Person;
  let citra: Person;
  let aniRecord: string;
  let budiRecord: string;

  const get = (token: string, url: string) => stack.api().get(url).auth(token, { type: 'bearer' });

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    org = await seedOrg(stack, OFFICE);
    ani = await org.hire('DX-001', 'ani@remcheck.test');
    budi = await org.hire('DX-002', 'budi@remcheck.test');
    citra = await org.hire('DX-003', 'citra@remcheck.test');
    const gone = await org.hire('DX-004', 'gone@remcheck.test');
    await stack
      .api()
      .delete(`/api/employees/${gone.id}`)
      .auth(org.hr, { type: 'bearer' })
      .expect(204);

    stack.setNow(wib('2026-12-09', '10:30'));
    aniRecord = (await checkIn(stack, ani.token).expect(201)).body.id;
    stack.setNow(wib('2026-12-09', '08:00'));
    budiRecord = (await checkIn(stack, budi.token).expect(201)).body.id;
  });

  it('filters the list to late arrivals with employee details', async () => {
    const res = await get(
      org.hr,
      '/api/attendance?from=2026-12-01&to=2026-12-31&status=late',
    ).expect(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0]).toMatchObject({
      id: aniRecord,
      status: { late: true },
      employee: { employeeNumber: 'DX-001', departmentName: 'Finance' },
    });
  });

  it('lists active employees without a record on a workday', async () => {
    const res = await get(org.hr, '/api/attendance/dashboard?date=2026-12-09').expect(200);
    expect(res.body).toMatchObject({ dayType: 'WORKDAY', present: 2, late: 1, activeEmployees: 3 });
    expect(res.body.notCheckedIn.map((e: { id: string }) => e.id)).toEqual([citra.id]);
  });

  it('expects nobody on a weekend or a holiday', async () => {
    const saturday = await get(org.hr, '/api/attendance/dashboard?date=2026-12-12').expect(200);
    expect(saturday.body).toMatchObject({ dayType: 'WEEKEND', notCheckedIn: [] });
    await stack
      .api()
      .post('/api/holidays')
      .auth(org.hr, { type: 'bearer' })
      .send({ date: '2026-12-25', name: 'Hari Raya Natal' })
      .expect(201);
    const christmas = await get(org.hr, '/api/attendance/dashboard?date=2026-12-25').expect(200);
    expect(christmas.body).toMatchObject({ dayType: 'HOLIDAY', notCheckedIn: [] });
  });

  it('shows a record and its photo to the owner and to HR only', async () => {
    await get(ani.token, `/api/attendance/${aniRecord}`).expect(200);
    await get(org.hr, `/api/attendance/${aniRecord}`).expect(200);
    const photo = await get(ani.token, `/api/attendance/${aniRecord}/photos/in`).expect(200);
    expect(photo.headers['content-type']).toBe('image/jpeg');
    await get(org.hr, `/api/attendance/${budiRecord}/photos/in`).expect(200);

    const record = await get(ani.token, `/api/attendance/${budiRecord}`).expect(404);
    expect(record.body.code).toBe('NOT_FOUND');
    await get(ani.token, `/api/attendance/${budiRecord}/photos/in`).expect(404);
    await get(ani.token, `/api/attendance/${aniRecord}/photos/out`).expect(404);
  });

  it('keeps the list, dashboard and export to admins', async () => {
    await get(ani.token, '/api/attendance?from=2026-12-01&to=2026-12-31').expect(403);
    await get(ani.token, '/api/attendance/dashboard').expect(403);
    await get(ani.token, '/api/attendance/export.csv?from=2026-12-01&to=2026-12-31').expect(403);
  });

  it('exports the filtered rows as CSV', async () => {
    const res = await get(org.hr, '/api/attendance/export.csv?from=2026-12-01&to=2026-12-31')
      .buffer(true)
      .parse((r, done) => {
        let text = '';
        r.on('data', (chunk: Buffer) => (text += chunk.toString('utf8')));
        r.on('end', () => done(null, text));
      })
      .expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toContain('absensi_2026-12-01_2026-12-31.csv');
    const lines = (res.body as string).replace(/^﻿/, '').trimEnd().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('DX-001,ani,Finance,10:30');
  });
});
