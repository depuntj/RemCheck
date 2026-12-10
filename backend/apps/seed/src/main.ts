import 'reflect-metadata';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { requireEnv, typeOrmOptions, wibDate, type ServicePrefix } from '@remcheck/common';
import { buildSeed } from './data.js';
import { placeholderPhoto } from './photos.js';

const PASSWORD = 'Password123!';
const BATCH = 200;

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

async function connect(prefix: ServicePrefix): Promise<DataSource> {
  const options = { ...typeOrmOptions(prefix, [], []), migrationsRun: false };
  return new DataSource(options).initialize();
}

/** Rows are camelCase objects; their keys become snake_case columns. */
async function insert(db: DataSource, table: string, rows: object[]): Promise<void> {
  if (rows.length === 0) return;
  const columns = Object.keys(rows[0]) as (keyof object)[];
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const placeholders = batch.map(() => `(${columns.map(() => '?').join(', ')})`).join(', ');
    await db.query(
      `INSERT INTO ${table} (${columns.map(snake).join(', ')}) VALUES ${placeholders}`,
      batch.flatMap((row) => columns.map((column) => row[column])),
    );
  }
}

async function main(): Promise<void> {
  const [auth, employee, attendance] = await Promise.all([
    connect('AUTH'),
    connect('EMPLOYEE'),
    connect('ATTENDANCE'),
  ]);
  try {
    const [{ n }] = await auth.query('SELECT COUNT(*) AS n FROM users');
    if (Number(n) > 0) {
      console.log('Seed skipped: accounts already exist.');
      return;
    }
    const seed = buildSeed(wibDate(new Date()));
    const passwordHash = await bcrypt.hash(PASSWORD, 12);

    await insert(employee, 'departments', seed.departments);
    await insert(employee, 'positions', seed.positions);
    await insert(employee, 'work_schedules', seed.schedules);
    await insert(
      employee,
      'employees',
      seed.employees.map(({ customSchedule, ...e }) => ({
        ...e,
        customWindowStart: customSchedule?.windowStart ?? null,
        customWindowEnd: customSchedule?.windowEnd ?? null,
        customMinWorkMinutes: customSchedule?.minWorkMinutes ?? null,
        customToleranceMinutes: customSchedule?.toleranceMinutes ?? null,
      })),
    );
    await insert(
      auth,
      'users',
      seed.accounts.map((a) => ({
        ...a,
        passwordHash,
        isLocked: false,
        mustChangePassword: false,
      })),
    );

    const photoRoot = requireEnv('PHOTO_DIR');
    const photos = new Map(seed.employees.map((e, i) => [e.id, placeholderPhoto(i)]));
    for (const record of seed.attendances) {
      for (const key of [record.checkInPhoto, record.checkOutPhoto]) {
        if (!key) continue;
        const path = join(photoRoot, key);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, photos.get(record.employeeId)!);
      }
    }

    await insert(attendance, 'holidays', seed.holidays);
    await insert(attendance, 'attendances', seed.attendances);
    await insert(attendance, 'corrections', seed.corrections);
    await insert(attendance, 'attendance_revisions', seed.revisions);
    await insert(attendance, 'leave_requests', seed.leave);
    console.log(
      `Seeded ${seed.employees.length} employees and ${seed.attendances.length} attendance records. ` +
        `Sign in with any @remcheck.test account and the password ${PASSWORD}.`,
    );
  } finally {
    await Promise.all([auth.destroy(), employee.destroy(), attendance.destroy()]);
  }
}

await main();
