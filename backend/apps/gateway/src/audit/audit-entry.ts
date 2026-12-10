import type { Actor, AuditAction, AuditRecordInput, ErrorBody } from '@remcheck/contracts';

/** The parts of an Express request the audit log reads. */
export interface AuditedRequest {
  audit?: { action: AuditAction };
  actor?: Actor;
  body?: unknown;
  params?: Record<string, string>;
  ip?: string;
}

export type AuditResult =
  { statusCode: number; body: unknown } | { statusCode: number; error: ErrorBody };

type Loose = Record<string, unknown> | undefined;

const record = (value: unknown): Loose =>
  value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);

/**
 * The name of whoever or whatever was changed. Only these name fields are read, so request
 * secrets such as passwords never reach the log.
 */
function labelOf(...sources: Loose[]): string | null {
  for (const source of sources) {
    const label =
      text(source?.fullName) ?? text(record(source?.employee)?.fullName) ?? text(source?.name);
    if (label) return label;
  }
  return null;
}

/** The entry for one finished request, or null when it should not be logged. */
export function auditEntry(req: AuditedRequest, result: AuditResult): AuditRecordInput | null {
  if (!req.audit) return null;
  const { action } = req.audit;
  const body = record(req.body);
  const email = action === 'auth.login' ? text(body?.email) : null;
  if (!req.actor && !email) return null;

  const reply = 'body' in result ? record(result.body) : undefined;
  const error = 'error' in result ? result.error : null;
  const isSignIn = action === 'auth.login';
  return {
    action,
    userId: req.actor?.userId ?? null,
    email,
    targetId: req.params?.id ?? req.params?.attendanceId ?? text(reply?.id),
    targetLabel: isSignIn ? null : labelOf(reply, body),
    outcome: result.statusCode >= 500 ? 'ERROR' : error ? 'REJECTED' : 'SUCCESS',
    statusCode: result.statusCode,
    errorCode: error?.code ?? null,
    reason: error?.message ?? null,
    ip: req.ip ?? null,
  };
}
