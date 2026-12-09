import type { DataSourceOptions } from 'typeorm';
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
    entities,
    migrations,
    migrationsRun: true,
    synchronize: false,
  };
}
