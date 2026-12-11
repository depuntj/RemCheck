import 'reflect-metadata';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DynamicModule, INestApplication, INestMicroservice, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { internalKey, verifyingDeserializer } from '@remcheck/common';
import type { Actor, Role } from '@remcheck/contracts';
import { AttendanceModule } from '../apps/attendance/src/attendance.module.js';
import { AuthModule } from '../apps/auth/src/auth.module.js';
import { AuthService } from '../apps/auth/src/auth.service.js';
import { EmployeeModule } from '../apps/employee/src/employee.module.js';
import { configureApp } from '../apps/gateway/src/app.setup.js';
import { GatewayModule } from '../apps/gateway/src/gateway.module.js';

const systemActor: Actor = { userId: 'system', employeeId: 'system', role: 'HR_ADMIN' };

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

async function startService(
  module: Type | DynamicModule,
  envPrefix: string,
): Promise<INestMicroservice> {
  const port = await freePort();
  process.env[`${envPrefix}_TCP_HOST`] = '127.0.0.1';
  process.env[`${envPrefix}_TCP_PORT`] = String(port);
  const service = await NestFactory.createMicroservice(module, {
    transport: Transport.TCP,
    options: { host: '127.0.0.1', port, deserializer: verifyingDeserializer(internalKey()) },
    logger: false,
    abortOnError: false,
  });
  await service.listen();
  return service;
}

async function clearTables(db: DataSource): Promise<void> {
  for (const { tableName } of db.entityMetadatas) {
    await db.query(`DELETE FROM ${tableName}`);
  }
}

export interface Stack {
  http: INestApplication;
  api: () => ReturnType<typeof request.agent>;
  services: Record<'auth' | 'employee' | 'attendance', INestMicroservice>;
  photoDir: string;
  /** Pins the attendance clock; null returns to real time. */
  setNow(iso: string | null): void;
  reset(): Promise<void>;
  createUser(user: {
    email: string;
    role?: Role;
    employeeId?: string;
    password?: string;
    /** Off by default: these stand in for accounts already in use, like the seeded ones. */
    mustChangePassword?: boolean;
  }): Promise<{
    userId: string;
    employeeId: string;
  }>;
  login(email: string, password?: string): Promise<string>;
  close(): Promise<void>;
}

export async function bootStack(): Promise<Stack> {
  const photoDir = await mkdtemp(join(tmpdir(), 'remcheck-photos-'));
  process.env.PHOTO_DIR = photoDir;
  let now: Date | null = null;
  const clock = () => now ?? new Date();
  const services = {
    auth: await startService(AuthModule, 'AUTH'),
    employee: await startService(EmployeeModule, 'EMPLOYEE'),
    attendance: await startService(AttendanceModule.register({ clock }), 'ATTENDANCE'),
  };
  const http = await NestFactory.create(GatewayModule, { logger: false, abortOnError: false });
  configureApp(http);
  await http.init();
  // Rate limits key on client IP; a fresh IP per test keeps their budgets apart.
  let client = 0;
  let clientIp = '10.0.0.1';
  const api = () => request.agent(http.getHttpServer()).set('X-Forwarded-For', clientIp);

  const stack: Stack = {
    http,
    api,
    services,
    photoDir,
    setNow(iso) {
      now = iso === null ? null : new Date(iso);
    },
    async reset() {
      now = null;
      await rm(join(photoDir, 'photos'), { recursive: true, force: true });
      for (const service of Object.values(services)) await clearTables(service.get(DataSource));
      client += 1;
      clientIp = `10.0.${Math.floor(client / 250)}.${(client % 250) + 1}`;
    },
    async createUser({
      email,
      role = 'EMPLOYEE',
      employeeId,
      password = 'Password123!',
      mustChangePassword = false,
    }) {
      const id = employeeId ?? crypto.randomUUID();
      const { userId } = await services.auth.get(AuthService).createAccount(systemActor, {
        employeeId: id,
        email,
        fullName: email,
        password,
        role: 'EMPLOYEE',
      });
      // Granting an admin role checks the granter's stored account, which the system actor has not.
      await services.auth
        .get(DataSource)
        .query('UPDATE users SET role = ?, must_change_password = ? WHERE id = ?', [
          role,
          mustChangePassword,
          userId,
        ]);
      return { userId, employeeId: id };
    },
    async login(email, password = 'Password123!') {
      const res = await api().post('/api/auth/login').send({ email, password }).expect(200);
      if (!res.body.user.mustChangePassword) return res.body.accessToken as string;
      // A first sign-in must replace the temporary password before anything else works.
      const changed = await api()
        .post('/api/auth/change-password')
        .auth(res.body.accessToken, { type: 'bearer' })
        .send({ currentPassword: password, newPassword: password })
        .expect(200);
      return changed.body.accessToken as string;
    },
    async close() {
      await http.close();
      for (const service of Object.values(services)) await service.close();
      await rm(photoDir, { recursive: true, force: true });
    },
  };
  return stack;
}
