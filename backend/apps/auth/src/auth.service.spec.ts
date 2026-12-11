import { describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import type { Actor, Role } from '@remcheck/contracts';
import type { AuditService } from './audit/audit.service.js';
import { AuthService } from './auth.service.js';
import type { TokenService } from './tokens/token.service.js';
import type { User } from './users/user.entity.js';

const user = (id: string, role: Role, overrides: Partial<User> = {}) =>
  ({ id, employeeId: `emp-${id}`, role, isLocked: false, ...overrides }) as User;

function serviceWith(rows: User[]) {
  const find = (where: Partial<User>) =>
    rows.find((row) => (where.id ? row.id === where.id : row.employeeId === where.employeeId)) ??
    null;
  const users = {
    findOneBy: vi.fn(async (where: Partial<User>) => find(where)),
    save: vi.fn(async (row: User) => row),
    create: vi.fn((row: Partial<User>) => ({ id: 'new', ...row }) as User),
    update: vi.fn(async () => ({ affected: 1 })),
    delete: vi.fn(async () => ({ affected: 1 })),
  };
  const tokens = { revokeAllFor: vi.fn(async () => {}) } as unknown as TokenService;
  const service = new AuthService(
    users as unknown as Repository<User>,
    tokens,
    {} as AuditService,
    () => new Date('2026-12-11T03:00:00Z'),
  );
  return { service, users };
}

const actorOf = (row: User, role: Role = row.role): Actor => ({
  userId: row.id,
  employeeId: row.employeeId,
  role,
});

const forbidden = { error: expect.objectContaining({ code: 'FORBIDDEN' }) };

const hr = user('hr1', 'HR_ADMIN');
const otherHr = user('hr2', 'HR_ADMIN');
const it1 = user('it1', 'IT_ADMIN');
const staff = user('staff', 'EMPLOYEE');
const ref = (row: User) => ({ employeeId: row.employeeId });
const identity = (row: User) => ({
  employeeId: row.employeeId,
  email: 'new@remcheck.test',
  fullName: 'New Name',
});

describe('AuthService account changes made through the employee record', () => {
  it('lets HR lock and remove an employee account', async () => {
    const { service, users } = serviceWith([hr, staff]);
    await service.lockByEmployee(actorOf(hr), ref(staff));
    await service.deleteAccountByEmployee(actorOf(hr), ref(staff));
    expect(users.save).toHaveBeenCalledWith(expect.objectContaining({ isLocked: true }));
    expect(users.delete).toHaveBeenCalledWith(ref(staff));
  });

  it('keeps HR from locking, removing or renaming an admin account', async () => {
    const { service, users } = serviceWith([hr, otherHr, it1]);
    for (const target of [it1, otherHr]) {
      await expect(service.lockByEmployee(actorOf(hr), ref(target))).rejects.toMatchObject(
        forbidden,
      );
      await expect(service.deleteAccountByEmployee(actorOf(hr), ref(target))).rejects.toMatchObject(
        forbidden,
      );
      await expect(service.updateIdentity(actorOf(hr), identity(target))).rejects.toMatchObject(
        forbidden,
      );
    }
    expect(users.save).not.toHaveBeenCalled();
    expect(users.delete).not.toHaveBeenCalled();
    expect(users.update).not.toHaveBeenCalled();
  });

  it('lets an IT admin lock, remove and rename another admin account', async () => {
    const { service, users } = serviceWith([hr, it1]);
    await service.updateIdentity(actorOf(it1), identity(hr));
    await service.lockByEmployee(actorOf(it1), ref(hr));
    await service.deleteAccountByEmployee(actorOf(it1), ref(hr));
    expect(users.update).toHaveBeenCalled();
    expect(users.delete).toHaveBeenCalledWith(ref(hr));
  });

  it('refuses an IT admin whose role was taken away since their token was issued', async () => {
    const demoted = user('it2', 'EMPLOYEE');
    const { service } = serviceWith([hr, demoted]);
    await expect(
      service.lockByEmployee(actorOf(demoted, 'IT_ADMIN'), ref(hr)),
    ).rejects.toMatchObject(forbidden);
  });

  it('refuses to lock or remove the account of whoever is asking', async () => {
    const { service } = serviceWith([hr, it1]);
    for (const self of [hr, it1]) {
      await expect(service.lockByEmployee(actorOf(self), ref(self))).rejects.toMatchObject(
        forbidden,
      );
      await expect(service.deleteAccountByEmployee(actorOf(self), ref(self))).rejects.toMatchObject(
        forbidden,
      );
    }
  });

  it('lets an admin rename their own account', async () => {
    const { service, users } = serviceWith([hr]);
    await service.updateIdentity(actorOf(hr), identity(hr));
    expect(users.update).toHaveBeenCalled();
  });
});

describe('AuthService.createAccount', () => {
  const request = (role: Role) => ({
    employeeId: 'emp-new',
    email: 'new@remcheck.test',
    fullName: 'New Hire',
    password: 'Welcome123!',
    role,
  });

  it('refuses an admin role from an IT admin whose role was taken away', async () => {
    const demoted = user('it2', 'EMPLOYEE');
    const { service, users } = serviceWith([demoted]);
    await expect(
      service.createAccount(actorOf(demoted, 'IT_ADMIN'), request('HR_ADMIN')),
    ).rejects.toMatchObject(forbidden);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('lets a current IT admin grant an admin role', async () => {
    const { service } = serviceWith([it1]);
    await expect(service.createAccount(actorOf(it1), request('HR_ADMIN'))).resolves.toEqual({
      userId: 'new',
    });
  });
});
