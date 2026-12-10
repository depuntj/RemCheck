import { describe, expect, it } from 'vitest';
import { hashPassword } from './passwords.js';

describe('hashPassword', () => {
  it('refuses a password bcrypt would silently cut short', async () => {
    // 36 two-byte letters: 36 characters, but 72 bytes is the most bcrypt reads.
    await expect(hashPassword('é'.repeat(37))).rejects.toMatchObject({
      error: expect.objectContaining({ code: 'VALIDATION' }),
    });
    await expect(hashPassword('é'.repeat(36))).resolves.toMatch(/^\$2/);
  });
});
