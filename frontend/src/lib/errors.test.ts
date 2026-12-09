import { describe, expect, it } from 'vitest';
import { ERROR_MESSAGES, messageFor } from './errors';

describe('messageFor', () => {
  it('has Indonesian copy for every error code', () => {
    for (const [code, message] of Object.entries(ERROR_MESSAGES)) {
      expect(message.trim(), code).not.toBe('');
    }
    expect(messageFor('ALREADY_CHECKED_IN')).toBe('Kamu sudah absen masuk hari ini.');
  });

  it('falls back to a generic message for codes it does not know', () => {
    expect(messageFor('SOMETHING_NEW')).toBe('Terjadi kesalahan. Coba lagi sebentar lagi.');
  });
});
