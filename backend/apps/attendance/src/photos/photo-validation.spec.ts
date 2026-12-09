import { describe, expect, it } from 'vitest';
import { MAX_PHOTO_BYTES, validatePhoto } from './photo-validation.js';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (err) {
    return (err as { getError(): { code: string } }).getError().code;
  }
  return undefined;
}

describe('validatePhoto', () => {
  it.each([
    ['image/jpeg', jpeg],
    ['image/png', png],
    ['image/webp', webp],
  ])('recognises %s by its magic bytes', (mime, bytes) => {
    expect(validatePhoto(bytes)).toEqual({ mime });
  });

  it('rejects a text file whatever it is named', () => {
    expect(codeOf(() => validatePhoto(Buffer.from('hello, this is not a photo')))).toBe(
      'INVALID_PHOTO',
    );
  });

  it('rejects a RIFF file that is not WebP', () => {
    const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVEfmt ')]);
    expect(codeOf(() => validatePhoto(wav))).toBe('INVALID_PHOTO');
  });

  it('rejects an empty upload', () => {
    expect(codeOf(() => validatePhoto(Buffer.alloc(0)))).toBe('INVALID_PHOTO');
  });

  it('accepts exactly 2 MB and rejects one byte more', () => {
    const atLimit = Buffer.concat([jpeg, Buffer.alloc(MAX_PHOTO_BYTES - jpeg.length)]);
    expect(validatePhoto(atLimit).mime).toBe('image/jpeg');
    const over = Buffer.concat([atLimit, Buffer.alloc(1)]);
    expect(codeOf(() => validatePhoto(over))).toBe('PHOTO_TOO_LARGE');
  });
});
