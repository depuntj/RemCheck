import { describe, expect, it } from 'vitest';
import type { Actor } from '@remcheck/contracts';
import { auditEntry, type AuditedRequest } from './audit-entry.js';

const hr: Actor = { userId: 'u1', employeeId: 'e1', role: 'HR_ADMIN' };
const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

const request = (overrides: Partial<AuditedRequest> = {}): AuditedRequest => ({
  audit: { action: 'employee.update' },
  actor: hr,
  body: {},
  params: {},
  ip: '10.0.0.7',
  ...overrides,
});

describe('auditEntry', () => {
  it('names the person a change was made to, from the reply first', () => {
    const entry = auditEntry(request({ params: { id: ID }, body: { fullName: 'Lama' } }), {
      statusCode: 200,
      body: { id: ID, fullName: 'Budi Santoso' },
    });
    expect(entry).toMatchObject({
      action: 'employee.update',
      userId: 'u1',
      email: null,
      targetId: ID,
      targetLabel: 'Budi Santoso',
      outcome: 'SUCCESS',
      statusCode: 200,
      errorCode: null,
      reason: null,
      ip: '10.0.0.7',
    });
  });

  it('falls back to the employee on the reply, then to the request body', () => {
    const leave = auditEntry(request({ params: { id: ID } }), {
      statusCode: 200,
      body: { id: ID, employee: { fullName: 'Dewi Lestari' } },
    });
    expect(leave?.targetLabel).toBe('Dewi Lestari');
    const rejected = auditEntry(request({ body: { name: 'Finance' } }), {
      statusCode: 409,
      error: { statusCode: 409, code: 'CONFLICT', message: 'Name taken' },
    });
    expect(rejected).toMatchObject({
      targetLabel: 'Finance',
      outcome: 'REJECTED',
      errorCode: 'CONFLICT',
      reason: 'Name taken',
    });
  });

  it('takes the id of a new record from the reply', () => {
    const entry = auditEntry(request({ audit: { action: 'employee.create' } }), {
      statusCode: 201,
      body: { id: ID, fullName: 'Baru' },
    });
    expect(entry?.targetId).toBe(ID);
  });

  it('records a sign-in by the email typed, and never a password', () => {
    const entry = auditEntry(
      request({
        audit: { action: 'auth.login' },
        actor: undefined,
        body: { email: 'it1@remcheck.test', password: 'Password123!' },
      }),
      { statusCode: 200, body: { accessToken: 'secret', user: { fullName: 'Rudi' } } },
    );
    expect(entry).toMatchObject({ userId: null, email: 'it1@remcheck.test', targetLabel: null });
    expect(JSON.stringify(entry)).not.toMatch(/Password123|secret/);
  });

  it('marks server faults as errors', () => {
    const entry = auditEntry(request(), {
      statusCode: 503,
      error: { statusCode: 503, code: 'SERVICE_UNAVAILABLE', message: 'down' },
    });
    expect(entry?.outcome).toBe('ERROR');
  });

  it('skips a request with no known person: an expired session is not news', () => {
    const entry = auditEntry(request({ actor: undefined }), {
      statusCode: 401,
      error: { statusCode: 401, code: 'UNAUTHORIZED', message: 'Please sign in' },
    });
    expect(entry).toBeNull();
  });

  it('skips a route that is not audited', () => {
    expect(auditEntry(request({ audit: undefined }), { statusCode: 200, body: {} })).toBeNull();
  });
});
