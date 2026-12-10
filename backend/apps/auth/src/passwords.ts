import bcrypt from 'bcryptjs';
import { appError } from '@remcheck/contracts';

const COST = 12;

/** bcrypt reads only this many bytes; anything after them would not count. */
export const MAX_PASSWORD_BYTES = 72;

// Compared against when the email is unknown, so both failures take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', COST);

export async function hashPassword(plain: string): Promise<string> {
  if (Buffer.byteLength(plain, 'utf8') > MAX_PASSWORD_BYTES) {
    throw appError('VALIDATION', 400, 'The password is too long');
  }
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string | undefined): Promise<boolean> {
  return bcrypt.compare(plain, hash ?? DUMMY_HASH);
}
