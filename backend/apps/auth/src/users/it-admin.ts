import type { Repository } from 'typeorm';
import { appError, type Actor } from '@remcheck/contracts';
import type { User } from './user.entity.js';

/**
 * Checks the stored account, not the token's claim: a demoted or locked IT admin keeps a
 * valid access token for up to 15 minutes and must not act as one with it.
 */
export async function assertItAdmin(
  users: Repository<User>,
  actor: Actor,
  message: string,
): Promise<void> {
  const self = actor.role === 'IT_ADMIN' ? await users.findOneBy({ id: actor.userId }) : null;
  if (self?.role !== 'IT_ADMIN' || self.isLocked) throw appError('FORBIDDEN', 403, message);
}
