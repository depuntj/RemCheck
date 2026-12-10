import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  LessThanOrEqual,
  Like,
  MoreThanOrEqual,
  Repository,
  type FindOptionsWhere,
} from 'typeorm';
import type {
  Actor,
  AuditEntryDto,
  AuditListQuery,
  AuditRecordInput,
  Page,
} from '@remcheck/contracts';
import { addDays, containing, wibToUtc } from '@remcheck/common';
import { assertItAdmin } from '../users/it-admin.js';
import { User } from '../users/user.entity.js';
import { AuditLog } from './audit-log.entity.js';

const MAX_PAGE_SIZE = 100;

const fit = (text: string | null, length: number) => (text === null ? null : text.slice(0, length));

const toDto = (log: AuditLog): AuditEntryDto => ({
  id: log.id,
  at: log.at.toISOString(),
  action: log.action,
  actorName: log.actorName,
  actorEmail: log.actorEmail,
  actorRole: log.actorRole,
  targetId: log.targetId,
  targetLabel: log.targetLabel,
  outcome: log.outcome,
  statusCode: log.statusCode,
  errorCode: log.errorCode,
  reason: log.reason,
  ip: log.ip,
});

function period(from?: string, to?: string) {
  const start = from ? wibToUtc(from, 0) : null;
  const end = to ? new Date(wibToUtc(addDays(to, 1), 0).getTime() - 1) : null;
  if (start && end) return Between(start, end);
  if (start) return MoreThanOrEqual(start);
  if (end) return LessThanOrEqual(end);
  return undefined;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async record(input: AuditRecordInput): Promise<void> {
    const email = input.email?.trim().toLowerCase() || null;
    const user = input.userId
      ? await this.users.findOneBy({ id: input.userId })
      : email
        ? await this.users.findOneBy({ email })
        : null;
    await this.logs.save(
      this.logs.create({
        action: input.action,
        actorUserId: user?.id ?? input.userId,
        actorName: user?.fullName ?? null,
        actorEmail: fit(user?.email ?? email, 255),
        actorRole: user?.role ?? null,
        targetId: fit(input.targetId, 36),
        targetLabel: fit(input.targetLabel, 255),
        outcome: input.outcome,
        statusCode: input.statusCode,
        errorCode: fit(input.errorCode, 40),
        reason: fit(input.reason, 255),
        ip: fit(input.ip, 45),
      }),
    );
  }

  /** Wrong-password sign-ins for this email since `since`, from any address. */
  failedSignInsSince(email: string, since: Date): Promise<number> {
    return this.logs.countBy({
      action: 'auth.login',
      actorEmail: email,
      errorCode: 'INVALID_CREDENTIALS',
      at: MoreThanOrEqual(since),
    });
  }

  async list(actor: Actor, query: AuditListQuery): Promise<Page<AuditEntryDto>> {
    await assertItAdmin(this.users, actor, 'Only IT admins can read the audit log');
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? 25));
    // TypeORM refuses undefined in a where clause, so only the filters that are set go in.
    const filters: FindOptionsWhere<AuditLog> = {};
    const at = period(query.from, query.to);
    if (at) filters.at = at;
    if (query.action) filters.action = query.action;
    if (query.outcome) filters.outcome = query.outcome;
    const search = query.search?.trim();
    const where = search
      ? [
          { ...filters, actorName: Like(containing(search)) },
          { ...filters, actorEmail: Like(containing(search.toLowerCase())) },
        ]
      : filters;
    const [logs, total] = await this.logs.findAndCount({
      where,
      order: { at: 'DESC', id: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { items: logs.map(toDto), total, page, pageSize };
  }
}
