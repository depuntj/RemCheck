import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '@remcheck/contracts';
import { errorCodeOf } from '../../../test/rpc.js';
import { AccountsService } from '../src/accounts/accounts.service.js';
import { AuthModule } from '../src/auth.module.js';
import { AuthService } from '../src/auth.service.js';

// Account management checks the stored account, so the IT admin is a real row (see beforeEach).
const itAdmin: Actor = { userId: '', employeeId: 'it-emp', role: 'IT_ADMIN' };
const hrAdmin: Actor = { userId: 'hr-user', employeeId: 'hr-emp', role: 'HR_ADMIN' };

describe('auth service', () => {
  let auth: AuthService;
  let accounts: AccountsService;
  let db: DataSource;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AuthModule] }).compile();
    auth = moduleRef.get(AuthService);
    accounts = moduleRef.get(AccountsService);
    db = moduleRef.get(DataSource);
  });

  afterAll(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await db.query('DELETE FROM refresh_tokens');
    await db.query('DELETE FROM users');
    await auth.createAccount(hrAdmin, {
      employeeId: 'emp-1',
      email: 'Budi@RemCheck.test',
      fullName: 'Budi Santoso',
      password: 'Password123!',
      role: 'EMPLOYEE',
    });
    await auth.createAccount(hrAdmin, {
      employeeId: itAdmin.employeeId,
      email: 'rizky@remcheck.test',
      fullName: 'Rizky Pratama',
      password: 'Password123!',
      role: 'EMPLOYEE',
    });
    await db.query("UPDATE users SET role = 'IT_ADMIN' WHERE employee_id = ?", [
      itAdmin.employeeId,
    ]);
    const [row] = await db.query('SELECT id FROM users WHERE employee_id = ?', [
      itAdmin.employeeId,
    ]);
    itAdmin.userId = row.id;
  });

  it('logs in with the right password, ignoring email case', async () => {
    const session = await auth.login({ email: 'budi@remcheck.test', password: 'Password123!' });
    expect(session.accessToken).toBeTruthy();
    expect(session.refreshToken).toBeTruthy();
    expect(session.user).toMatchObject({
      employeeId: 'emp-1',
      role: 'EMPLOYEE',
      mustChangePassword: true,
    });
  });

  it('rejects a wrong password and an unknown email the same way', async () => {
    expect(await errorCodeOf(auth.login({ email: 'budi@remcheck.test', password: 'nope' }))).toBe(
      'INVALID_CREDENTIALS',
    );
    expect(await errorCodeOf(auth.login({ email: 'ghost@remcheck.test', password: 'x' }))).toBe(
      'INVALID_CREDENTIALS',
    );
  });

  it('rejects a locked account', async () => {
    await auth.lockByEmployee(hrAdmin, { employeeId: 'emp-1' });
    expect(
      await errorCodeOf(auth.login({ email: 'budi@remcheck.test', password: 'Password123!' })),
    ).toBe('ACCOUNT_LOCKED');
  });

  it('rotates refresh tokens and refuses a used one', async () => {
    const first = await auth.login({ email: 'budi@remcheck.test', password: 'Password123!' });
    const second = await auth.refresh({ refreshToken: first.refreshToken });
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(await errorCodeOf(auth.refresh({ refreshToken: first.refreshToken }))).toBe(
      'UNAUTHORIZED',
    );
  });

  it('revokes every session when a used refresh token is replayed', async () => {
    const first = await auth.login({ email: 'budi@remcheck.test', password: 'Password123!' });
    const second = await auth.refresh({ refreshToken: first.refreshToken });
    await errorCodeOf(auth.refresh({ refreshToken: first.refreshToken }));
    expect(await errorCodeOf(auth.refresh({ refreshToken: second.refreshToken }))).toBe(
      'UNAUTHORIZED',
    );
  });

  it('logs out by revoking the refresh token', async () => {
    const session = await auth.login({ email: 'budi@remcheck.test', password: 'Password123!' });
    await auth.logout({ refreshToken: session.refreshToken });
    expect(await errorCodeOf(auth.refresh({ refreshToken: session.refreshToken }))).toBe(
      'UNAUTHORIZED',
    );
  });

  it('revokes sessions when an account is locked', async () => {
    const session = await auth.login({ email: 'budi@remcheck.test', password: 'Password123!' });
    await auth.lockByEmployee(hrAdmin, { employeeId: 'emp-1' });
    expect(await errorCodeOf(auth.refresh({ refreshToken: session.refreshToken }))).toBe(
      'UNAUTHORIZED',
    );
  });

  it('changes the password and clears the forced change', async () => {
    const session = await auth.login({ email: 'budi@remcheck.test', password: 'Password123!' });
    const actor: Actor = {
      userId: session.user.userId,
      employeeId: 'emp-1',
      role: 'EMPLOYEE',
    };
    expect(
      await errorCodeOf(
        auth.changePassword(actor, { currentPassword: 'wrong', newPassword: 'NewPass123!' }),
      ),
    ).toBe('INVALID_CREDENTIALS');
    await auth.changePassword(actor, {
      currentPassword: 'Password123!',
      newPassword: 'NewPass123!',
    });
    const again = await auth.login({ email: 'budi@remcheck.test', password: 'NewPass123!' });
    expect(again.user.mustChangePassword).toBe(false);
  });

  it('refuses a duplicate email', async () => {
    const duplicate = auth.createAccount(hrAdmin, {
      employeeId: 'emp-2',
      email: 'budi@remcheck.test',
      fullName: 'Other',
      password: 'Password123!',
      role: 'EMPLOYEE',
    });
    expect(await errorCodeOf(duplicate)).toBe('CONFLICT');
  });

  it('lets only IT create admin accounts', async () => {
    const byHr = auth.createAccount(hrAdmin, {
      employeeId: 'emp-3',
      email: 'sari@remcheck.test',
      fullName: 'Sari',
      password: 'Password123!',
      role: 'HR_ADMIN',
    });
    expect(await errorCodeOf(byHr)).toBe('FORBIDDEN');
  });

  it('keeps account management to IT admins', async () => {
    const [account] = (await accounts.list(itAdmin, {})).items;
    expect(
      await errorCodeOf(accounts.setRole(hrAdmin, { userId: account.userId, role: 'HR_ADMIN' })),
    ).toBe('FORBIDDEN');
    await accounts.setRole(itAdmin, { userId: account.userId, role: 'HR_ADMIN' });
    expect(await accounts.rolesOf({ userIds: [account.userId] })).toEqual({
      [account.userId]: 'HR_ADMIN',
    });
  });

  it('forces a password change after an IT reset', async () => {
    const [account] = (await accounts.list(itAdmin, {})).items;
    await accounts.resetPassword(itAdmin, { userId: account.userId, password: 'Reset1234!' });
    const session = await auth.login({ email: 'budi@remcheck.test', password: 'Reset1234!' });
    expect(session.user.mustChangePassword).toBe(true);
  });
});
