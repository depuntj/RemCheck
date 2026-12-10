import { describe, expect, it } from 'vitest';
import { containing } from './like.js';

describe('containing', () => {
  it('wraps the search in wildcards', () => {
    expect(containing('budi')).toBe('%budi%');
  });

  it("keeps the user's own wildcards and backslashes literal", () => {
    expect(containing('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });
});
