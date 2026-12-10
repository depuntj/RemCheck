import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_JWT_SECRET, jwtSecret } from './env.js';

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
