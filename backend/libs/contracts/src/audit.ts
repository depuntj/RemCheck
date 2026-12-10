import type { PageQuery } from './actor.js';
import type { Role } from './roles.js';

/** Every action the audit log knows; each changing gateway route is tagged with one. */
export const AUDIT_ACTIONS = [
  'auth.login',
  'auth.changePassword',
  'account.setRole',
  'account.resetPassword',
  'account.lock',
  'account.unlock',
  'employee.create',
  'employee.update',
  'employee.setLeaveAllowance',
  'employee.delete',
  'department.create',
  'department.update',
  'department.delete',
  'position.create',
  'position.update',
  'position.delete',
  'schedule.create',
  'schedule.update',
  'schedule.delete',
  'holiday.create',
  'holiday.update',
  'holiday.delete',
  'attendance.checkIn',
  'attendance.checkOut',
  'overtime.review',
  'correction.create',
  'correction.approve',
  'correction.reject',
  'leave.create',
  'leave.cancel',
  'leave.approve',
  'leave.reject',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** SUCCESS: done. REJECTED: refused with a 4xx, such as no access or invalid input. ERROR: 5xx. */
export const AUDIT_OUTCOMES = ['SUCCESS', 'REJECTED', 'ERROR'] as const;

export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

/**
 * What the gateway reports for one request. `userId` is the signed-in actor; a sign-in has
 * none yet and gives the `email` it was attempted with instead.
 */
export interface AuditRecordInput {
  action: AuditAction;
  userId: string | null;
  email: string | null;
  targetId: string | null;
  targetLabel: string | null;
  outcome: AuditOutcome;
  statusCode: number;
  errorCode: string | null;
  reason: string | null;
  ip: string | null;
}

/** The actor is copied when the entry is written, so later renames do not rewrite history. */
export interface AuditEntryDto {
  id: string;
  at: string;
  action: AuditAction;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: Role | null;
  targetId: string | null;
  targetLabel: string | null;
  outcome: AuditOutcome;
  statusCode: number;
  errorCode: string | null;
  reason: string | null;
  ip: string | null;
}

/** `search` matches the actor's name or email; `from` and `to` are WIB dates, inclusive. */
export interface AuditListQuery extends PageQuery {
  from?: string;
  to?: string;
  action?: AuditAction;
  outcome?: AuditOutcome;
}
