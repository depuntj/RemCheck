import type { PageQuery } from './actor.js';
import type { Role } from './roles.js';

export interface SessionUser {
  userId: string;
  employeeId: string;
  email: string;
  fullName: string;
  role: Role;
  mustChangePassword: boolean;
}

export interface AccessTokenPayload {
  sub: string;
  employeeId: string;
  role: Role;
  /** Set while a temporary password is still in use: only the password change is allowed. */
  mustChangePassword?: true;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshRequest {
  refreshToken: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface CreateAccountRequest {
  employeeId: string;
  email: string;
  fullName: string;
  password: string;
  role: Role;
}

export interface UpdateIdentityRequest {
  employeeId: string;
  email: string;
  fullName: string;
}

export interface EmployeeRef {
  employeeId: string;
}

export interface AccountDto {
  userId: string;
  employeeId: string;
  email: string;
  fullName: string;
  role: Role;
  isLocked: boolean;
  lastLoginAt: string | null;
}

export type AccountListQuery = PageQuery;

export interface SetRoleRequest {
  userId: string;
  role: Role;
}

export interface ResetPasswordRequest {
  userId: string;
  password: string;
}

export interface UserRef {
  userId: string;
}

export interface RolesOfRequest {
  userIds: string[];
}
