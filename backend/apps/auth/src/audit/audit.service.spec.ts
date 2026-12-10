import { describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import type { Actor, AuditRecordInput } from '@remcheck/contracts';
import type { User } from '../users/user.entity.js';
import type { AuditLog } from './audit-log.entity.js';
import { AuditService } from './audit.service.js';

const people = [
  { id: 'u1', email: 'hr1@remcheck.test', fullName: 'Sari', role: 'HR_ADMIN', isLocked: false },
  { id: 'it1', email: 'it1@remcheck.test', fullName: 'Rudi', role: 'IT_ADMIN', isLocked: false },
  { id: 'it2', email: 'it2@remcheck.test', fullName: 'Lama', role: 'EMPLOYEE', isLocked: false },
] as User[];

function serviceWith() {
  const saved: Partial<AuditLog>[] = [];
  const users = {
    findOneBy: vi.fn(
      async (where: Partial<User>) =>
        people.find((p) => (where.id ? p.id === where.id : p.email === where.email)) ?? null,
    ),
  } as unknown as Repository<User>;
  const logs = {
    create: vi.fn((row: Partial<AuditLog>) => row),
    save: vi.fn(async (row: Partial<AuditLog>) => {
      saved.push(row);
      return row;
    }),
    findAndCount: vi.fn(async () => [[], 0]),
  } as unknown as Repository<AuditLog>;
  return { service: new AuditService(logs, users), saved, logs };
}

const input = (overrides: Partial<AuditRecordInput> = {}): AuditRecordInput => ({
  action: 'employee.update',
  userId: null,
  email: null,
  targetId: null,
  targetLabel: null,
  outcome: 'SUCCESS',
  statusCode: 200,
  errorCode: null,
  reason: null,
  ip: '10.0.0.1',
  ...overrides,
});

describe('AuditService.record', () => {
  it('copies the signed-in actor as they are now', async () => {
    const { service, saved } = serviceWith();
    await service.record(input({ userId: 'u1' }));
    expect(saved[0]).toMatchObject({
      actorUserId: 'u1',
      actorName: 'Sari',
      actorEmail: 'hr1@remcheck.test',
      actorRole: 'HR_ADMIN',
    });
  });

  it('finds a sign-in by its email, and keeps an unknown email as typed', async () => {
    const { service, saved } = serviceWith();
    await service.record(input({ action: 'auth.login', email: 'IT1@remcheck.test ' }));
    await service.record(
      input({ action: 'auth.login', email: 'nobody@x.test', outcome: 'REJECTED' }),
    );
    expect(saved[0]).toMatchObject({ actorUserId: 'it1', actorName: 'Rudi' });
    expect(saved[1]).toMatchObject({
      actorUserId: null,
      actorName: null,
      actorEmail: 'nobody@x.test',
      actorRole: null,
    });
  });

  it('cuts long text to fit its column', async () => {
    const { service, saved } = serviceWith();
    await service.record(input({ targetLabel: 'x'.repeat(400), reason: 'y'.repeat(400) }));
    expect(saved[0].targetLabel).toHaveLength(255);
    expect(saved[0].reason).toHaveLength(255);
  });
});

describe('AuditService.list', () => {
  const it2: Actor = { userId: 'it2', employeeId: 'e', role: 'IT_ADMIN' };

  it('is for current IT admins only', async () => {
    const { service } = serviceWith();
    const hr: Actor = { userId: 'u1', employeeId: 'e', role: 'HR_ADMIN' };
    for (const actor of [hr, it2]) {
      await expect(service.list(actor, {})).rejects.toMatchObject({
        error: expect.objectContaining({ code: 'FORBIDDEN' }),
      });
    }
  });

  it('leaves unset filters out of the query, which TypeORM refuses as undefined', async () => {
    const { service, logs } = serviceWith();
    const it1: Actor = { userId: 'it1', employeeId: 'e', role: 'IT_ADMIN' };
    await service.list(it1, { search: 'sari' });
    const [options] = vi.mocked(logs.findAndCount).mock.calls[0] as unknown as [
      { where: Record<string, unknown>[] },
    ];
    expect(options.where.map((where) => Object.keys(where))).toEqual([
      ['actorName'],
      ['actorEmail'],
    ]);
  });

  it('reads WIB dates as whole days, newest first', async () => {
    const { service, logs } = serviceWith();
    const it1: Actor = { userId: 'it1', employeeId: 'e', role: 'IT_ADMIN' };
    await service.list(it1, { from: '2026-12-01', to: '2026-12-10', outcome: 'REJECTED' });
    const [options] = vi.mocked(logs.findAndCount).mock.calls[0] as unknown as [
      { where: { at: { value: Date[] }; outcome: string }; order: object },
    ];
    expect(options.where.at.value.map((d) => d.toISOString())).toEqual([
      '2026-11-30T17:00:00.000Z',
      '2026-12-10T16:59:59.999Z',
    ]);
    expect(options.where.outcome).toBe('REJECTED');
    expect(options.order).toEqual({ at: 'DESC', id: 'DESC' });
  });
});
