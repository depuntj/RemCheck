import { RpcException } from '@nestjs/microservices';
import { isAdmin, type Role } from './roles.js';

export type ErrorCode =
  | 'VALIDATION'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'IN_USE'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL'
  | 'ALREADY_CHECKED_IN'
  | 'NO_OPEN_ATTENDANCE'
  | 'LOCATION_REQUIRED'
  | 'INVALID_PHOTO'
  | 'PHOTO_TOO_LARGE'
  | 'ACCOUNT_LOCKED'
  | 'INVALID_CREDENTIALS'
  | 'CORRECTION_NOT_ALLOWED'
  | 'CORRECTION_OPEN'
  | 'NOT_PENDING'
  | 'SELF_APPROVAL'
  | 'WRONG_SIDE'
  | 'SIDE_ALREADY_APPROVED'
  | 'SAME_PERSON_BOTH_SIDES'
  | 'ON_LEAVE'
  | 'LEAVE_OVERLAP'
  | 'LEAVE_QUOTA_EXCEEDED'
  | 'PASSWORD_CHANGE_REQUIRED';

export interface ErrorBody {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
}

export function appError(
  code: ErrorCode,
  statusCode: number,
  message: string,
  details?: unknown,
): RpcException {
  const body: ErrorBody = { statusCode, code, message };
  if (details !== undefined) body.details = details;
  return new RpcException(body);
}

export function isErrorBody(value: unknown): value is ErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ErrorBody).statusCode === 'number' &&
    typeof (value as ErrorBody).code === 'string'
  );
}

export function assertAdmin(actor: { role: Role }, action = 'do this'): void {
  if (!isAdmin(actor.role)) throw appError('FORBIDDEN', 403, `Only admins can ${action}`);
}
