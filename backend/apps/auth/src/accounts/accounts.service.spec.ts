import { describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import type { Actor } from '@remcheck/contracts';
import type { TokenService } from '../tokens/token.service.js';
import type { User } from '../users/user.entity.js';
import { AccountsService } from './accounts.service.js';

const user = (id: string, overrides: Partial<User> = {}) =>
  ({ id, role: 'IT_ADMIN', isLocked: false, ...overrides }) as User;

function serviceWith(rows: User[]) {
  const users = {
    findOneBy: vi.fn(async ({ id }: { id: string }) => rows.find((row) => row.id === id) ?? null),
    save: vi.fn(async (row: User) => row),
  } as unknown as Repository<User>;
  const tokens = { revokeAllFor: vi.fn(async () => {}) } as unknown as TokenService;
  return new AccountsService(users, tokens);
}

// The access token still says IT_ADMIN for up to 15 minutes after a change.
const staleIt: Actor = { userId: 'it2', employeeId: 'e2', role: 'IT_ADMIN' };

describe('AccountsService', () => {
  it('refuses an IT admin whose role was taken away since their token was issued', async () => {
    const service = serviceWith([user('it1'), user('it2', { role: 'EMPLOYEE' })]);
    await expect(
      service.resetPassword(staleIt, { userId: 'it1', password: 'Takeover123!' }),
    ).rejects.toMatchObject({ error: expect.objectContaining({ code: 'FORBIDDEN' }) });
  });

  it('refuses an IT admin whose account was locked since their token was issued', async () => {
    const service = serviceWith([user('it1'), user('it2', { isLocked: true })]);
    await expect(service.lock(staleIt, { userId: 'it1' })).rejects.toMatchObject({
      error: expect.objectContaining({ code: 'FORBIDDEN' }),
    });
  });

  it('lets a current IT admin act on someone else', async () => {
    const service = serviceWith([user('it1', { role: 'EMPLOYEE' }), user('it2')]);
    await expect(service.lock(staleIt, { userId: 'it1' })).resolves.toMatchObject({
      isLocked: true,
    });
  });
});
