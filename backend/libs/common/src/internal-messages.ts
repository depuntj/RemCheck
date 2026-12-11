import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Messages between the gateway and the services carry the caller's actor, which the services
 * act on. Each one is signed with INTERNAL_KEY, so nothing else that reaches a service port
 * can pose as a caller, alter a message, or send one again.
 */

/** No service handles this, so a refused message is answered as an unknown one. */
export const REFUSED_PATTERN = 'internal.refused';

const MAX_AGE_MS = 30_000;

interface Packet {
  pattern: unknown;
  data?: unknown;
  [field: string]: unknown;
}

interface Sealed {
  body: string;
  at: number;
  sig: string;
}

type Now = () => number;

const patternKey = (pattern: unknown) =>
  typeof pattern === 'string' ? pattern : JSON.stringify(pattern);

function signature(key: string, pattern: string, at: number, body: string): Buffer {
  return createHmac('sha256', key).update(`${pattern}\n${at}\n${body}`).digest();
}

function isSealed(data: unknown): data is Sealed {
  const sealed = data as Sealed | null;
  return (
    typeof sealed?.body === 'string' &&
    typeof sealed.at === 'number' &&
    typeof sealed.sig === 'string'
  );
}

/** The client side: signs every message a ClientProxy sends. */
export function signingSerializer(key: string, now: Now = Date.now) {
  return {
    serialize(packet: Packet): Packet {
      const at = now();
      const body = JSON.stringify(packet.data ?? null);
      const sig = signature(key, patternKey(packet.pattern), at, body).toString('base64url');
      return { ...packet, data: { body, at, sig } satisfies Sealed };
    },
  };
}

/** The server side: unwraps signed messages and turns any other into a refused one. */
export function verifyingDeserializer(key: string, now: Now = Date.now) {
  // Signatures seen within the age limit, oldest first; anything older is refused by age.
  const seen = new Map<string, number>();

  function forgetOld(time: number) {
    for (const [sig, at] of seen) {
      if (at >= time - MAX_AGE_MS) break;
      seen.delete(sig);
    }
  }

  function open(packet: Packet): unknown {
    const sealed = packet.data;
    if (!isSealed(sealed)) return undefined;
    const time = now();
    if (Math.abs(time - sealed.at) > MAX_AGE_MS || seen.has(sealed.sig)) return undefined;
    const expected = signature(key, patternKey(packet.pattern), sealed.at, sealed.body);
    const given = Buffer.from(sealed.sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
    forgetOld(time);
    seen.set(sealed.sig, sealed.at);
    return JSON.parse(sealed.body);
  }

  return {
    deserialize(packet: Packet): Packet {
      const data = open(packet);
      if (data === undefined) return { ...packet, pattern: REFUSED_PATTERN, data: null };
      return { ...packet, data };
    },
  };
}
