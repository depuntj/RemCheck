import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Like, Repository } from 'typeorm';
import {
  appError,
  type AccountDto,
  type AccountListQuery,
  type Actor,
  type Page,
  type ResetPasswordRequest,
  type Role,
  type RolesOfRequest,
  type SetRoleRequest,
  type UserRef,
} from '@remcheck/contracts';
import { hashPassword } from '../passwords.js';
import { TokenService } from '../tokens/token.service.js';
import { User } from '../users/user.entity.js';
import { toAccountDto } from '../users/user.mapper.js';

const MAX_PAGE_SIZE = 100;

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly tokens: TokenService,
  ) {}

  async list(actor: Actor, query: AccountListQuery): Promise<Page<AccountDto>> {
    await this.assertIt(actor);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? 20));
    const search = query.search?.trim();
    const where = search
      ? [{ fullName: Like(`%${search}%`) }, { email: Like(`%${search.toLowerCase()}%`) }]
      : {};
    const [users, total] = await this.users.findAndCount({
      where,
      order: { fullName: 'ASC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { items: users.map(toAccountDto), total, page, pageSize };
  }

  async setRole(actor: Actor, { userId, role }: SetRoleRequest): Promise<AccountDto> {
    const user = await this.findOther(actor, userId);
    user.role = role;
    await this.users.save(user);
    await this.tokens.revokeAllFor(user.id);
    return toAccountDto(user);
  }

  async resetPassword(actor: Actor, { userId, password }: ResetPasswordRequest): Promise<void> {
    const user = await this.findOther(actor, userId);
    user.passwordHash = await hashPassword(password);
    user.mustChangePassword = true;
    await this.users.save(user);
    await this.tokens.revokeAllFor(user.id);
  }

  async lock(actor: Actor, { userId }: UserRef): Promise<AccountDto> {
    const user = await this.findOther(actor, userId);
    user.isLocked = true;
    await this.users.save(user);
    await this.tokens.revokeAllFor(user.id);
    return toAccountDto(user);
  }

  async unlock(actor: Actor, { userId }: UserRef): Promise<AccountDto> {
    const user = await this.findOther(actor, userId);
    user.isLocked = false;
    await this.users.save(user);
    return toAccountDto(user);
  }

  async rolesOf({ userIds }: RolesOfRequest): Promise<Record<string, Role>> {
    if (userIds.length === 0) return {};
    const users = await this.users.findBy({ id: In(userIds) });
    return Object.fromEntries(users.map((user) => [user.id, user.role]));
  }

  /**
   * Checks the stored account, not the token's claim: a demoted or locked IT admin keeps a
   * valid access token for up to 15 minutes and must not reset anyone's password with it.
   */
  private async assertIt(actor: Actor) {
    const self =
      actor.role === 'IT_ADMIN' ? await this.users.findOneBy({ id: actor.userId }) : null;
    if (self?.role !== 'IT_ADMIN' || self.isLocked) {
      throw appError('FORBIDDEN', 403, 'Only IT admins can manage accounts');
    }
  }

  private async findOther(actor: Actor, userId: string): Promise<User> {
    await this.assertIt(actor);
    if (userId === actor.userId) {
      throw appError('FORBIDDEN', 403, 'You cannot change your own account here');
    }
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw appError('NOT_FOUND', 404, 'Account not found');
    return user;
  }
}
