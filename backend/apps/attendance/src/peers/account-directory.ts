import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { P, type Actor, type Role } from '@remcheck/contracts';
import { call } from './rpc.js';

export const AUTH_SERVICE = 'AUTH_SERVICE';

/** The attendance service's view of the auth service. */
@Injectable()
export class AccountDirectory {
  constructor(@Inject(AUTH_SERVICE) private readonly client: ClientProxy) {}

  /** Current roles by user id; unknown users are absent. */
  rolesOf(actor: Actor, userIds: string[]): Promise<Record<string, Role>> {
    if (userIds.length === 0) return Promise.resolve({});
    return call(this.client, 'auth', P.ACCOUNTS_ROLES_OF, actor, { userIds });
  }
}
