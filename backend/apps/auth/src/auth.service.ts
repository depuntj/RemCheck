import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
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
import { CLOCK, type Clock } from '@remcheck/common';
import { hashPassword, verifyPassword } from './passwords.js';
import { TokenService } from './tokens/token.service.js';
import { User } from './users/user.entity.js';
import { normalizeEmail, toSessionUser } from './users/user.mapper.js';

export function isDuplicateKey(err: unknown): boolean {
  return (
    err instanceof QueryFailedError &&
    (err.driverError as { code?: string } | undefined)?.code === 'ER_DUP_ENTRY'
  );
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly tokens: TokenService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async login({ email, password }: LoginRequest): Promise<Session> {
    const user = await this.users.findOneBy({ email: normalizeEmail(email) });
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

  async changePassword(actor: Actor, request: ChangePasswordRequest): Promise<void> {
    const user = await this.findUser(actor.userId);
    if (!(await verifyPassword(request.currentPassword, user.passwordHash))) {
      throw appError('INVALID_CREDENTIALS', 401, 'Current password is incorrect');
    }
    user.passwordHash = await hashPassword(request.newPassword);
    user.mustChangePassword = false;
    await this.users.save(user);
  }

  async createAccount(actor: Actor, request: CreateAccountRequest): Promise<{ userId: string }> {
    if (!isAdmin(actor.role)) throw appError('FORBIDDEN', 403, 'Only admins can create accounts');
    if (request.role !== 'EMPLOYEE' && actor.role !== 'IT_ADMIN') {
      throw appError('FORBIDDEN', 403, 'Only IT admins can grant admin roles');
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
    await this.users.delete({ employeeId });
  }

  async lockByEmployee(actor: Actor, { employeeId }: EmployeeRef): Promise<void> {
    if (!isAdmin(actor.role)) throw appError('FORBIDDEN', 403, 'Only admins can lock accounts');
    const user = await this.users.findOneBy({ employeeId });
    if (!user) return;
    user.isLocked = true;
    await this.users.save(user);
    await this.tokens.revokeAllFor(user.id);
  }

  private async findUser(userId: string): Promise<User> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw appError('NOT_FOUND', 404, 'Account not found');
    return user;
  }
}
