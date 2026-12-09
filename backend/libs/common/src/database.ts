import { QueryFailedError, type DataSourceOptions } from 'typeorm';
import { intEnv, requireEnv } from './env.js';

export type ServicePrefix = 'AUTH' | 'EMPLOYEE' | 'ATTENDANCE';

export function typeOrmOptions(
  prefix: ServicePrefix,
  entities: DataSourceOptions['entities'],
  migrations: DataSourceOptions['migrations'],
): DataSourceOptions {
  return {
    type: 'mysql',
    host: requireEnv(`${prefix}_DB_HOST`),
    port: intEnv(`${prefix}_DB_PORT`, 3306),
    username: requireEnv(`${prefix}_DB_USER`),
    password: requireEnv(`${prefix}_DB_PASSWORD`),
    database: requireEnv(`${prefix}_DB_NAME`),
    timezone: 'Z',
    // MySQL 8.4 signs in with caching_sha2_password; without TLS the driver must fetch the
    // server key, which is acceptable only on a private network, so it is opt-in.
    extra: { allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true' },
    entities,
    migrations,
    migrationsRun: true,
    synchronize: false,
  };
}

export function isDuplicateKey(err: unknown): boolean {
  return (
    err instanceof QueryFailedError &&
    (err.driverError as { code?: string } | undefined)?.code === 'ER_DUP_ENTRY'
  );
}
