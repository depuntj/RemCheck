import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_INTERNAL_KEY, DEMO_JWT_SECRET, internalKey, jwtSecret } from './env.js';

describe('jwtSecret', () => {
  const original = process.env.JWT_SECRET;
  afterEach(() => {
    process.env.JWT_SECRET = original;
    vi.restoreAllMocks();
  });

  it('refuses a secret short enough to guess', () => {
    process.env.JWT_SECRET = 'short-secret';
    expect(() => jwtSecret()).toThrow(/at least 32/);
  });

  it('warns while the public demo secret is in use', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    process.env.JWT_SECRET = DEMO_JWT_SECRET;
    expect(jwtSecret()).toBe(DEMO_JWT_SECRET);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/demo JWT_SECRET/));
  });

  it('accepts a long private secret quietly', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    process.env.JWT_SECRET = 'x'.repeat(48);
    expect(jwtSecret()).toBe('x'.repeat(48));
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('internalKey', () => {
  const original = process.env.INTERNAL_KEY;
  afterEach(() => {
    process.env.INTERNAL_KEY = original;
    vi.restoreAllMocks();
  });

  it('refuses a key short enough to guess', () => {
    process.env.INTERNAL_KEY = 'short-key';
    expect(() => internalKey()).toThrow(/INTERNAL_KEY must be at least 32/);
  });

  it('warns while the public demo key is in use', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    process.env.INTERNAL_KEY = DEMO_INTERNAL_KEY;
    expect(internalKey()).toBe(DEMO_INTERNAL_KEY);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/demo INTERNAL_KEY/));
  });
});
