const defaults: Record<string, string> = {
  JWT_SECRET: 'test-secret-that-is-long-enough-for-hs256',
  INTERNAL_KEY: 'test-internal-key-that-is-long-enough',
  WEB_ORIGIN: 'http://localhost:5173',
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true',
  AUTH_DB_HOST: '127.0.0.1',
  AUTH_DB_PORT: '3307',
  AUTH_DB_USER: 'auth_svc',
  AUTH_DB_PASSWORD: 'auth_pass',
  AUTH_DB_NAME: 'auth_db_test',
  EMPLOYEE_DB_HOST: '127.0.0.1',
  EMPLOYEE_DB_PORT: '3307',
  EMPLOYEE_DB_USER: 'employee_svc',
  EMPLOYEE_DB_PASSWORD: 'employee_pass',
  EMPLOYEE_DB_NAME: 'employee_db_test',
  ATTENDANCE_DB_HOST: '127.0.0.1',
  ATTENDANCE_DB_PORT: '3307',
  ATTENDANCE_DB_USER: 'attendance_svc',
  ATTENDANCE_DB_PASSWORD: 'attendance_pass',
  ATTENDANCE_DB_NAME: 'attendance_db_test',
};

for (const [key, value] of Object.entries(defaults)) {
  process.env[key] ??= value;
}
