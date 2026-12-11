import { describe, expect, it } from 'vitest';
import { REFUSED_PATTERN, signingSerializer, verifyingDeserializer } from './internal-messages.js';

const KEY = 'k'.repeat(40);
const T0 = Date.parse('2026-12-11T03:00:00Z');
const actor = { userId: 'u1', employeeId: 'e1', role: 'EMPLOYEE' };

function link({ sentAt = T0, receivedAt = T0, receiverKey = KEY } = {}) {
  let receiverNow = receivedAt;
  const serializer = signingSerializer(KEY, () => sentAt);
  const deserializer = verifyingDeserializer(receiverKey, () => receiverNow);
  return {
    seal: (pattern: string, data: unknown) => serializer.serialize({ id: '1', pattern, data }),
    open: (packet: object) => deserializer.deserialize(packet),
    advance: (ms: number) => (receiverNow += ms),
  };
}

describe('internal messages', () => {
  it('delivers a signed message unchanged', () => {
    const { seal, open } = link();
    const data = { actor, data: { id: 'a1', at: '2026-12-11' } };
    expect(open(seal('attendance.get', data))).toEqual({
      id: '1',
      pattern: 'attendance.get',
      data,
    });
  });

  it('refuses a message with no signature', () => {
    const { open } = link();
    const forged = { id: '1', pattern: 'accounts.setRole', data: { actor, data: {} } };
    expect(open(forged)).toEqual({ id: '1', pattern: REFUSED_PATTERN, data: null });
  });

  it('refuses a message signed with another key', () => {
    const { seal, open } = link({ receiverKey: 'z'.repeat(40) });
    expect(open(seal('auth.me', { actor })).pattern).toBe(REFUSED_PATTERN);
  });

  it('refuses a signed message whose body was changed', () => {
    const { seal, open } = link();
    const sealed = seal('auth.me', { actor });
    const body = JSON.stringify({ actor: { ...actor, role: 'IT_ADMIN' } });
    const tampered = { ...sealed, data: { ...(sealed.data as object), body } };
    expect(open(tampered).pattern).toBe(REFUSED_PATTERN);
  });

  it('refuses a signed message sent to another pattern', () => {
    const { seal, open } = link();
    const sealed = seal('auth.me', { actor });
    expect(open({ ...sealed, pattern: 'accounts.setRole' }).pattern).toBe(REFUSED_PATTERN);
  });

  it('refuses a message delivered twice', () => {
    const { seal, open } = link();
    const sealed = seal('auth.me', { actor });
    expect(open(sealed).pattern).toBe('auth.me');
    expect(open(sealed).pattern).toBe(REFUSED_PATTERN);
  });

  it('refuses a message older than 30 seconds', () => {
    const { seal, open } = link({ receivedAt: T0 + 31_000 });
    expect(open(seal('auth.me', { actor })).pattern).toBe(REFUSED_PATTERN);
  });

  it('keeps refusing a replay after older messages are forgotten', () => {
    const { seal, open, advance } = link();
    const sealed = seal('auth.me', { actor });
    open(sealed);
    advance(31_000);
    expect(open(sealed).pattern).toBe(REFUSED_PATTERN);
  });
});
