export const ROLES = ['EMPLOYEE', 'HR_ADMIN', 'IT_ADMIN'] as const;

export type Role = (typeof ROLES)[number];

export const ADMIN_ROLES: readonly Role[] = ['HR_ADMIN', 'IT_ADMIN'];

export function isAdmin(role: Role): boolean {
  return ADMIN_ROLES.includes(role);
}
