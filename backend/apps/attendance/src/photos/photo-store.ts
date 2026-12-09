import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { appError } from '@remcheck/contracts';
import { CLOCK, requireEnv, wibDate, type Clock } from '@remcheck/common';
import { EXTENSION, validatePhoto, type PhotoMime } from './photo-validation.js';

const KEY_PATTERN = /^photos\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

const MIME_BY_EXTENSION = Object.fromEntries(
  Object.entries(EXTENSION).map(([mime, ext]) => [ext, mime as PhotoMime]),
);

@Injectable()
export class PhotoStore {
  private readonly root = requireEnv('PHOTO_DIR');

  constructor(@Inject(CLOCK) private readonly clock: Clock) {}

  /** Validates the bytes and picks their storage key without writing anything yet. */
  keyFor(bytes: Buffer): string {
    const { mime } = validatePhoto(bytes);
    const [year, month] = wibDate(this.clock()).split('-');
    return `photos/${year}/${month}/${randomUUID()}.${EXTENSION[mime]}`;
  }

  async write(key: string, bytes: Buffer): Promise<void> {
    if (!KEY_PATTERN.test(key)) throw new Error(`Refusing to write photo key ${key}`);
    const path = join(this.root, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes, { flag: 'wx' });
  }

  async read(key: string): Promise<{ bytes: Buffer; mime: PhotoMime }> {
    if (!KEY_PATTERN.test(key)) throw appError('NOT_FOUND', 404, 'Photo not found');
    try {
      const bytes = await readFile(join(this.root, key));
      return { bytes, mime: MIME_BY_EXTENSION[key.slice(key.lastIndexOf('.') + 1)] };
    } catch {
      throw appError('NOT_FOUND', 404, 'Photo not found');
    }
  }

  async remove(key: string): Promise<void> {
    if (KEY_PATTERN.test(key)) await rm(join(this.root, key), { force: true });
  }
}
