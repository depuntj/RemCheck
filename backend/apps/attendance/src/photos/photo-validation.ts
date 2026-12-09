import { appError } from '@remcheck/contracts';

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type PhotoMime = 'image/jpeg' | 'image/png' | 'image/webp';

export const EXTENSION: Record<PhotoMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const startsWith = (bytes: Buffer, signature: number[], offset = 0) =>
  signature.every((byte, i) => bytes[offset + i] === byte);

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

function sniff(bytes: Buffer): PhotoMime | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  return null;
}

/** Trusts the file's bytes, never its name or declared content type. */
export function validatePhoto(bytes: Buffer): { mime: PhotoMime } {
  if (bytes.length > MAX_PHOTO_BYTES) {
    throw appError('PHOTO_TOO_LARGE', 413, 'The photo must be 2 MB or smaller');
  }
  const mime = sniff(bytes);
  if (!mime) throw appError('INVALID_PHOTO', 400, 'The photo must be a JPEG, PNG or WebP image');
  return { mime };
}
