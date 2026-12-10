import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Actor, Role } from '@remcheck/contracts';

export const IS_PUBLIC = 'isPublic';
export const DURING_PASSWORD_CHANGE = 'duringPasswordChange';
export const ROLES = 'roles';

export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Open to a user who still has to replace a temporary password; every other route is not. */
export const DuringPasswordChange = () => SetMetadata(DURING_PASSWORD_CHANGE, true);

export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const AdminOnly = () => Roles('HR_ADMIN', 'IT_ADMIN');

export interface ActorRequest {
  actor?: Actor;
}

export const CurrentActor = createParamDecorator((_: unknown, ctx: ExecutionContext): Actor => {
  const actor = ctx.switchToHttp().getRequest<ActorRequest>().actor;
  if (!actor) throw new Error('CurrentActor used on a public route');
  return actor;
});
