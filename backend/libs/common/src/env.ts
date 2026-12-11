export function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

export function intEnv(name: string, fallback?: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') {
    if (fallback === undefined) throw new Error(`Missing required environment variable ${name}`);
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value)) throw new Error(`Environment variable ${name} must be an integer`);
  return value;
}

/** The values docker-compose.yml falls back to, so the demo starts with one command. */
export const DEMO_JWT_SECRET = 'local-demo-secret-change-me-before-any-real-use';
export const DEMO_INTERNAL_KEY = 'local-demo-internal-key-change-me-before-any-real-use';

const MIN_SECRET_LENGTH = 32;

/** A short secret is refused and the public demo one is called out at every start. */
function secretEnv(name: string, demo: string, risk: string): string {
  const secret = requireEnv(name);
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`${name} must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  if (secret === demo) {
    console.warn(`Using the public demo ${name}: ${risk}. Set ${name} before any real use.`);
  }
  return secret;
}

/** The key access tokens are signed with. Anyone who knows it can sign in as anyone. */
export function jwtSecret(): string {
  return secretEnv('JWT_SECRET', DEMO_JWT_SECRET, 'anyone can forge a session');
}

/** The key messages between the services are signed with. Anyone who knows it can act as anyone. */
export function internalKey(): string {
  return secretEnv('INTERNAL_KEY', DEMO_INTERNAL_KEY, 'anyone on the network can call a service');
}
