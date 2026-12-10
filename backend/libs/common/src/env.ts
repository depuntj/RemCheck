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

/** The value docker-compose.yml falls back to, so the demo starts with one command. */
export const DEMO_JWT_SECRET = 'local-demo-secret-change-me-before-any-real-use';

const MIN_SECRET_LENGTH = 32;

/**
 * The key access tokens are signed with. Anyone who knows it can sign in as anyone, so a
 * short one is refused and the public demo one is called out at every start.
 */
export function jwtSecret(): string {
  const secret = requireEnv('JWT_SECRET');
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  if (secret === DEMO_JWT_SECRET) {
    console.warn(
      'Using the public demo JWT_SECRET: anyone can forge a session. Set JWT_SECRET before any real use.',
    );
  }
  return secret;
}
