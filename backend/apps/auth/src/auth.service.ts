import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  appError,
  isAdmin,
  type Actor,
  type ChangePasswordRequest,
  type CreateAccountRequest,
  type EmployeeRef,
  type LoginRequest,
  type RefreshRequest,
  type Session,
  type SessionUser,
  type UpdateIdentityRequest,
} from '@remcheck/contracts';
import { CLOCK, isDuplicateKey, type Clock } from '@remcheck/common';
import { AuditService } from './audit/audit.service.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { TokenService } from './tokens/token.service.js';
import { assertItAdmin } from './users/it-admin.js';
import { User } from './users/user.entity.js';
import { normalizeEmail, toSessionUser } from './users/user.mapper.js';

/** The per-address rate limit cannot stop guesses spread over many addresses; this can. */
const MAX_FAILED_SIGN_INS = 10;
const FAILED_SIGN_IN_WINDOW_MS = 15 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async login({ email, password }: LoginRequest): Promise<Session> {
    const address = normalizeEmail(email);
    const since = new Date(this.clock().getTime() - FAILED_SIGN_IN_WINDOW_MS);
    // Checked before the password, so a paused account reveals nothing about a guess.
    if ((await this.audit.failedSignInsSince(address, since)) >= MAX_FAILED_SIGN_INS) {
      throw appError(
        'RATE_LIMITED',
        429,
        'Too many wrong passwords for this account; try again in 15 minutes',
      );
    }
    const user = await this.users.findOneBy({ email: address });
    const valid = await verifyPassword(password, user?.passwordHash);
    if (!user || !valid) {
      throw appError('INVALID_CREDENTIALS', 401, 'Email or password is incorrect');
    }
    if (user.isLocked) throw appError('ACCOUNT_LOCKED', 403, 'This account is locked');
    user.lastLoginAt = this.clock();
    await this.users.save(user);
    return { ...(await this.tokens.issue(user)), user: toSessionUser(user) };
  }

  async refresh({ refreshToken }: RefreshRequest): Promise<Session> {
    const userId = await this.tokens.consume(refreshToken);
    const user = await this.users.findOneBy({ id: userId });
    if (!user || user.isLocked) {
      throw appError('UNAUTHORIZED', 401, 'Session expired, please sign in again');
    }
    return { ...(await this.tokens.issue(user)), user: toSessionUser(user) };
  }

  logout({ refreshToken }: RefreshRequest): Promise<void> {
    return this.tokens.revoke(refreshToken);
  }

  async me(actor: Actor): Promise<SessionUser> {
    return toSessionUser(await this.findUser(actor.userId));
  }

  /**
   * Ends every session, this one included, and starts a fresh one: a device that knew the
   * old password must not stay signed in, and the new token no longer asks for a change.
   */
  async changePassword(actor: Actor, request: ChangePasswordRequest): Promise<Session> {
    const user = await this.findUser(actor.userId);
    if (!(await verifyPassword(request.currentPassword, user.passwordHash))) {
      throw appError('INVALID_CREDENTIALS', 401, 'Current password is incorrect');
    }
    user.passwordHash = await hashPassword(request.newPassword);
    user.mustChangePassword = false;
    await this.users.save(user);
    await this.tokens.revokeAllFor(user.id);
    return { ...(await this.tokens.issue(user)), user: toSessionUser(user) };
  }

  async createAccount(actor: Actor, request: CreateAccountRequest): Promise<{ userId: string }> {
    if (!isAdmin(actor.role)) throw appError('FORBIDDEN', 403, 'Only admins can create accounts');
    if (request.role !== 'EMPLOYEE') {
      await assertItAdmin(this.users, actor, 'Only IT admins can grant admin roles');
    }
    try {
      const user = await this.users.save(
        this.users.create({
          employeeId: request.employeeId,
          email: normalizeEmail(request.email),
          fullName: request.fullName,
          passwordHash: await hashPassword(request.password),
          role: request.role,
          isLocked: false,
          mustChangePassword: true,
          lastLoginAt: null,
        }),
      );
      return { userId: user.id };
    } catch (err) {
      if (isDuplicateKey(err)) throw appError('CONFLICT', 409, 'This email is already in use');
      throw err;
    }
  }

  async updateIdentity(actor: Actor, request: UpdateIdentityRequest): Promise<void> {
    if (!isAdmin(actor.role)) throw appError('FORBIDDEN', 403, 'Only admins can edit employees');
    const target = await this.users.findOneBy({ employeeId: request.employeeId });
    if (target && target.id !== actor.userId) await this.assertMayManage(actor, target);
    try {
      await this.users.update(
        { employeeId: request.employeeId },
        { email: normalizeEmail(request.email), fullName: request.fullName },
      );
    } catch (err) {
      if (isDuplicateKey(err)) throw appError('CONFLICT', 409, 'This email is already in use');
      throw err;
    }
  }

  async deleteAccountByEmployee(actor: Actor, { employeeId }: EmployeeRef): Promise<void> {
    if (!isAdmin(actor.role)) throw appError('FORBIDDEN', 403, 'Only admins can remove accounts');
    const target = await this.users.findOneBy({ employeeId });
    if (!target) return;
    await this.assertMayRemove(actor, target);
    await this.users.delete({ employeeId });
  }

  async lockByEmployee(actor: Actor, { employeeId }: EmployeeRef): Promise<void> {
    if (!isAdmin(actor.role)) throw appError('FORBIDDEN', 403, 'Only admins can lock accounts');
    const user = await this.users.findOneBy({ employeeId });
    if (!user) return;
    await this.assertMayRemove(actor, user);
    user.isLocked = true;
    await this.users.save(user);
    await this.tokens.revokeAllFor(user.id);
  }

  private async assertMayRemove(actor: Actor, target: User): Promise<void> {
    if (target.id === actor.userId) {
      throw appError('FORBIDDEN', 403, 'You cannot lock or remove your own account');
    }
    await this.assertMayManage(actor, target);
  }

  /** Admin accounts are IT's to manage, so HR reaching one through its employee record is refused. */
  private async assertMayManage(actor: Actor, target: User): Promise<void> {
    if (target.role !== 'EMPLOYEE') {
      await assertItAdmin(this.users, actor, 'Only IT admins can change an admin account');
    }
  }

  private async findUser(userId: string): Promise<User> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw appError('NOT_FOUND', 404, 'Account not found');
    return user;
  }
}
