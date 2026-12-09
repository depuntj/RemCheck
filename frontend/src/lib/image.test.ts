import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compressImage } from './image';

describe('compressImage', () => {
  let drawn: { width: number; height: number } | null;
  let encoded: { type?: string; quality?: number } | null;

  beforeEach(() => {
    drawn = null;
    encoded = null;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return {
        drawImage: (_: unknown, _x: number, _y: number, width: number, height: number) => {
          drawn = { width, height };
        },
      } as unknown as CanvasRenderingContext2D;
    } as unknown as HTMLCanvasElement['getContext']);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      callback: BlobCallback,
      type?: string,
      quality?: number,
    ) {
      encoded = { type, quality };
      callback(new Blob(['jpeg'], { type: 'image/jpeg' }));
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  const bitmap = (width: number, height: number) =>
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width, height, close: vi.fn() })),
    );

  it('scales the longest edge down to 1280 and re-encodes as JPEG', async () => {
    bitmap(4000, 3000);
    const out = await compressImage(new Blob(['raw']));
    expect(drawn).toEqual({ width: 1280, height: 960 });
    expect(encoded).toEqual({ type: 'image/jpeg', quality: 0.75 });
    expect(out.type).toBe('image/jpeg');
  });

  it('handles portrait photos', async () => {
    bitmap(1080, 2400);
    await compressImage(new Blob(['raw']));
    expect(drawn).toEqual({ width: 576, height: 1280 });
  });

  it('never upscales a small photo', async () => {
    bitmap(640, 480);
    await compressImage(new Blob(['raw']));
    expect(drawn).toEqual({ width: 640, height: 480 });
  });
});
