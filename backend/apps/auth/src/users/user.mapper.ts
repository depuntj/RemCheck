import type { AccountDto, SessionUser } from '@remcheck/contracts';
import type { User } from './user.entity.js';

export function toSessionUser(user: User): SessionUser {
  return {
    userId: user.id,
    employeeId: user.employeeId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

export function toAccountDto(user: User): AccountDto {
  return {
    userId: user.id,
    employeeId: user.employeeId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isLocked: user.isLocked,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
