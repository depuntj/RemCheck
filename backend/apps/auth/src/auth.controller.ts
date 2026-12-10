import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  P,
  type AccountListQuery,
  type AuditListQuery,
  type AuditRecordInput,
  type ChangePasswordRequest,
  type CreateAccountRequest,
  type EmployeeRef,
  type LoginRequest,
  type Msg,
  type RefreshRequest,
  type ResetPasswordRequest,
  type RolesOfRequest,
  type SetRoleRequest,
  type UpdateIdentityRequest,
  type UserRef,
} from '@remcheck/contracts';
import { AccountsService } from './accounts/accounts.service.js';
import { AuditService } from './audit/audit.service.js';
import { AuthService } from './auth.service.js';

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly accounts: AccountsService,
    private readonly audit: AuditService,
  ) {}

  @MessagePattern(P.AUTH_LOGIN)
  login(@Payload() data: LoginRequest) {
    return this.auth.login(data);
  }

  @MessagePattern(P.AUTH_REFRESH)
  refresh(@Payload() data: RefreshRequest) {
    return this.auth.refresh(data);
  }

  @MessagePattern(P.AUTH_LOGOUT)
  async logout(@Payload() data: RefreshRequest) {
    await this.auth.logout(data);
    return { ok: true };
  }

  @MessagePattern(P.AUTH_ME)
  me(@Payload() { actor }: Msg<unknown>) {
    return this.auth.me(actor);
  }

  @MessagePattern(P.AUTH_CHANGE_PASSWORD)
  async changePassword(@Payload() { actor, data }: Msg<ChangePasswordRequest>) {
    await this.auth.changePassword(actor, data);
    return { ok: true };
  }

  @MessagePattern(P.AUTH_CREATE_ACCOUNT)
  createAccount(@Payload() { actor, data }: Msg<CreateAccountRequest>) {
    return this.auth.createAccount(actor, data);
  }

  @MessagePattern(P.AUTH_UPDATE_IDENTITY)
  async updateIdentity(@Payload() { actor, data }: Msg<UpdateIdentityRequest>) {
    await this.auth.updateIdentity(actor, data);
    return { ok: true };
  }

  @MessagePattern(P.AUTH_DELETE_ACCOUNT_BY_EMPLOYEE)
  async deleteAccountByEmployee(@Payload() { actor, data }: Msg<EmployeeRef>) {
    await this.auth.deleteAccountByEmployee(actor, data);
    return { ok: true };
  }

  @MessagePattern(P.AUTH_LOCK_BY_EMPLOYEE)
  async lockByEmployee(@Payload() { actor, data }: Msg<EmployeeRef>) {
    await this.auth.lockByEmployee(actor, data);
    return { ok: true };
  }

  @MessagePattern(P.ACCOUNTS_LIST)
  list(@Payload() { actor, data }: Msg<AccountListQuery>) {
    return this.accounts.list(actor, data);
  }

  @MessagePattern(P.ACCOUNTS_SET_ROLE)
  setRole(@Payload() { actor, data }: Msg<SetRoleRequest>) {
    return this.accounts.setRole(actor, data);
  }

  @MessagePattern(P.ACCOUNTS_RESET_PASSWORD)
  async resetPassword(@Payload() { actor, data }: Msg<ResetPasswordRequest>) {
    await this.accounts.resetPassword(actor, data);
    return { ok: true };
  }

  @MessagePattern(P.ACCOUNTS_LOCK)
  lock(@Payload() { actor, data }: Msg<UserRef>) {
    return this.accounts.lock(actor, data);
  }

  @MessagePattern(P.ACCOUNTS_UNLOCK)
  unlock(@Payload() { actor, data }: Msg<UserRef>) {
    return this.accounts.unlock(actor, data);
  }

  @MessagePattern(P.ACCOUNTS_ROLES_OF)
  rolesOf(@Payload() { data }: Msg<RolesOfRequest>) {
    return this.accounts.rolesOf(data);
  }

  /** Sent by the gateway itself, with no actor: a sign-in is recorded before there is one. */
  @MessagePattern(P.AUDIT_RECORD)
  async record(@Payload() input: AuditRecordInput) {
    await this.audit.record(input);
    return { ok: true };
  }

  @MessagePattern(P.AUDIT_LIST)
  auditList(@Payload() { actor, data }: Msg<AuditListQuery>) {
    return this.audit.list(actor, data);
  }
}
