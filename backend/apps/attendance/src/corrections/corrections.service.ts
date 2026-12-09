import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository, type EntityManager } from 'typeorm';
import {
  appError,
  assertAdmin,
  isAdmin,
  type Actor,
  type ApprovalSide,
  type CorrectionDecision,
  type CorrectionDto,
  type CorrectionListQuery,
  type CorrectionRequest,
} from '@remcheck/contracts';
import { addDays, CLOCK, wibDate, wibMinuteOfDay, type Clock } from '@remcheck/common';
import { Attendance, AttendanceRevision, Correction } from '../entities.js';
import { AccountDirectory } from '../peers/account-directory.js';
import { EmployeeDirectory } from '../peers/employee-directory.js';
import { isLate, isShortHours } from '../rules/attendance-rules.js';
import {
  approve,
  initialState,
  reject,
  revalidate,
  type ApprovalState,
} from './correction-approval.js';

const CORRECTION_WINDOW_DAYS = 30;
const LIST_LIMIT = 200;
const LOCK = { mode: 'pessimistic_write' } as const;

const iso = (date: Date | null) => (date ? date.toISOString() : null);

function parseTime(value: string | undefined, label: string): Date | null {
  if (value === undefined) return null;
  const time = new Date(value);
  if (Number.isNaN(time.getTime()))
    throw appError('VALIDATION', 400, `${label} is not a valid time`);
  return time;
}

function stateOf(correction: Correction, ownerEmployeeId: string): ApprovalState {
  return {
    status: correction.status,
    ownerEmployeeId,
    hrApprovedBy: correction.hrApprovedBy,
    itApprovedBy: correction.itApprovedBy,
  };
}

function awaiting(state: ApprovalState): ApprovalSide[] {
  if (state.status !== 'PENDING') return [];
  const sides: ApprovalSide[] = [];
  if (state.hrApprovedBy === null) sides.push('HR');
  if (state.itApprovedBy === null) sides.push('IT');
  return sides;
}

function canDecide(state: ApprovalState, actor: Actor): boolean {
  if (state.status !== 'PENDING' || state.ownerEmployeeId === actor.employeeId) return false;
  if (actor.role === 'HR_ADMIN') {
    return state.hrApprovedBy === null && state.itApprovedBy !== actor.userId;
  }
  if (actor.role === 'IT_ADMIN') {
    return state.itApprovedBy === null && state.hrApprovedBy !== actor.userId;
  }
  return false;
}

@Injectable()
export class CorrectionsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(Correction) private readonly corrections: Repository<Correction>,
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly employees: EmployeeDirectory,
    private readonly accounts: AccountDirectory,
  ) {}

  async create(actor: Actor, request: CorrectionRequest): Promise<CorrectionDto> {
    const proposedIn = parseTime(request.proposedCheckInAt, 'The check-in time');
    const proposedOut = parseTime(request.proposedCheckOutAt, 'The check-out time');
    if (!proposedIn && !proposedOut) {
      throw appError('VALIDATION', 400, 'Propose a check-in time, a check-out time, or both');
    }
    const reason = request.reason?.trim();
    if (!reason) throw appError('VALIDATION', 400, 'Give a reason for the correction');

    const correction = await this.db.transaction(async (tx) => {
      const record = await tx
        .getRepository(Attendance)
        .findOne({ where: { id: request.attendanceId }, lock: LOCK });
      if (!record || (!isAdmin(actor.role) && record.employeeId !== actor.employeeId)) {
        throw appError('NOT_FOUND', 404, 'Attendance not found');
      }
      const now = this.clock();
      if (record.workDate < addDays(wibDate(now), -CORRECTION_WINDOW_DAYS)) {
        throw appError(
          'CORRECTION_NOT_ALLOWED',
          422,
          `Only records from the last ${CORRECTION_WINDOW_DAYS} days can be corrected`,
        );
      }
      this.assertTimesFit(record, proposedIn, proposedOut, now);
      const repo = tx.getRepository(Correction);
      if (await repo.existsBy({ attendanceId: record.id, status: 'PENDING' })) {
        throw appError('CORRECTION_OPEN', 409, 'This record already has a correction in progress');
      }
      const state = initialState(record.employeeId, actor);
      const created = repo.create({
        attendanceId: record.id,
        requestedBy: actor.userId,
        reason,
        proposedCheckInAt: proposedIn,
        proposedCheckOutAt: proposedOut,
        status: state.status,
        hrApprovedBy: state.hrApprovedBy,
        hrApprovedAt: state.hrApprovedBy ? now : null,
        itApprovedBy: state.itApprovedBy,
        itApprovedAt: state.itApprovedBy ? now : null,
        rejectedBy: null,
        rejectedAt: null,
        rejectionNote: null,
        appliedAt: null,
      });
      await repo.insert(created);
      return created;
    });
    return this.one(actor, correction);
  }

  async approve(actor: Actor, { id }: CorrectionDecision): Promise<CorrectionDto> {
    const correction = await this.decide(id, async (tx, correction, record) => {
      const now = this.clock();
      let next = approve(stateOf(correction, record.employeeId), actor);
      if (next.status === 'APPROVED') {
        const approvers = [next.hrApprovedBy, next.itApprovedBy].filter((u) => u !== null);
        next = revalidate(next, await this.accounts.rolesOf(actor, approvers));
      }
      correction.hrApprovedAt =
        next.hrApprovedBy === null
          ? null
          : next.hrApprovedBy === correction.hrApprovedBy
            ? correction.hrApprovedAt
            : now;
      correction.itApprovedAt =
        next.itApprovedBy === null
          ? null
          : next.itApprovedBy === correction.itApprovedBy
            ? correction.itApprovedAt
            : now;
      Object.assign(correction, {
        status: next.status,
        hrApprovedBy: next.hrApprovedBy,
        itApprovedBy: next.itApprovedBy,
      });
      if (next.status === 'APPROVED') await this.applyTo(tx, correction, record, now);
    });
    return this.one(actor, correction);
  }

  async reject(actor: Actor, { id, note }: CorrectionDecision): Promise<CorrectionDto> {
    const correction = await this.decide(id, async (_tx, correction, record) => {
      const next = reject(stateOf(correction, record.employeeId), actor);
      Object.assign(correction, {
        status: next.status,
        rejectedBy: actor.userId,
        rejectedAt: this.clock(),
        rejectionNote: note?.trim() || null,
      });
    });
    return this.one(actor, correction);
  }

  async mine(actor: Actor): Promise<CorrectionDto[]> {
    const rows = await this.corrections
      .createQueryBuilder('c')
      .innerJoin(Attendance, 'a', 'a.id = c.attendance_id')
      .where('a.employee_id = :employeeId', { employeeId: actor.employeeId })
      .orderBy('c.created_at', 'DESC')
      .take(LIST_LIMIT)
      .getMany();
    return this.toDtos(actor, rows);
  }

  async inbox(actor: Actor, { status = 'PENDING' }: CorrectionListQuery): Promise<CorrectionDto[]> {
    assertAdmin(actor, 'review corrections');
    const rows = await this.corrections.find({
      where: { status },
      order: { createdAt: 'DESC' },
      take: LIST_LIMIT,
    });
    return this.toDtos(actor, rows);
  }

  /** Corrections the caller could approve right now; drives the navigation badge. */
  async pendingCount(actor: Actor): Promise<{ count: number }> {
    if (!isAdmin(actor.role)) return { count: 0 };
    const rows = await this.corrections.findBy({ status: 'PENDING' });
    const owners = await this.ownersOf(rows);
    const count = rows.filter((c) =>
      canDecide(stateOf(c, owners.get(c.attendanceId) ?? ''), actor),
    ).length;
    return { count };
  }

  /**
   * Locks the record, then the correction, always in that order, so concurrent decisions on
   * the same correction queue up instead of deadlocking or applying twice.
   */
  private async decide(
    id: string,
    change: (tx: EntityManager, correction: Correction, record: Attendance) => Promise<void>,
  ): Promise<Correction> {
    const found = await this.corrections.findOneBy({ id });
    if (!found) throw appError('NOT_FOUND', 404, 'Correction not found');
    return this.db.transaction(async (tx) => {
      const record = await tx
        .getRepository(Attendance)
        .findOneOrFail({ where: { id: found.attendanceId }, lock: LOCK });
      const correction = await tx
        .getRepository(Correction)
        .findOneOrFail({ where: { id }, lock: LOCK });
      await change(tx, correction, record);
      await tx.getRepository(Correction).save(correction);
      return correction;
    });
  }

  private async applyTo(
    tx: EntityManager,
    correction: Correction,
    record: Attendance,
    now: Date,
  ): Promise<void> {
    const revisions: Partial<AttendanceRevision>[] = [];
    const change = (field: string, before: Date | null, after: Date) => {
      if (before?.getTime() === after.getTime()) return;
      revisions.push({
        attendanceId: record.id,
        correctionId: correction.id,
        field,
        oldValue: iso(before),
        newValue: iso(after),
      });
    };
    if (correction.proposedCheckInAt) {
      change('check_in_at', record.checkInAt, correction.proposedCheckInAt);
      record.checkInAt = correction.proposedCheckInAt;
    }
    if (correction.proposedCheckOutAt) {
      change('check_out_at', record.checkOutAt, correction.proposedCheckOutAt);
      record.checkOutAt = correction.proposedCheckOutAt;
    }
    const checkInMinute = wibMinuteOfDay(record.checkInAt);
    record.isLate = isLate(checkInMinute, record, record.dayType);
    record.isShortHours = record.checkOutAt
      ? isShortHours(checkInMinute, wibMinuteOfDay(record.checkOutAt), record, record.dayType)
      : null;
    record.isCorrected = true;
    await tx.getRepository(Attendance).save(record);
    if (revisions.length) await tx.getRepository(AttendanceRevision).insert(revisions);
    correction.appliedAt = now;
  }

  private assertTimesFit(
    record: Attendance,
    proposedIn: Date | null,
    proposedOut: Date | null,
    now: Date,
  ): void {
    for (const time of [proposedIn, proposedOut]) {
      if (time && wibDate(time) !== record.workDate) {
        throw appError('VALIDATION', 400, `Proposed times must fall on ${record.workDate}`);
      }
      if (time && time > now) {
        throw appError('VALIDATION', 400, 'Proposed times cannot be in the future');
      }
    }
    const checkIn = proposedIn ?? record.checkInAt;
    const checkOut = proposedOut ?? record.checkOutAt;
    if (checkOut && checkOut <= checkIn) {
      throw appError('VALIDATION', 400, 'Check-out must be after check-in');
    }
  }

  private async one(actor: Actor, correction: Correction): Promise<CorrectionDto> {
    const [dto] = await this.toDtos(actor, [correction]);
    return dto;
  }

  private async ownersOf(rows: Correction[]): Promise<Map<string, string>> {
    if (rows.length === 0) return new Map();
    const records = await this.attendances.find({
      select: { id: true, employeeId: true },
      where: { id: In(rows.map((c) => c.attendanceId)) },
    });
    return new Map(records.map((r) => [r.id, r.employeeId]));
  }

  private async toDtos(actor: Actor, rows: Correction[]): Promise<CorrectionDto[]> {
    if (rows.length === 0) return [];
    const records = new Map(
      (await this.attendances.findBy({ id: In(rows.map((c) => c.attendanceId)) })).map((r) => [
        r.id,
        r,
      ]),
    );
    const employees = await this.employees.summaries(
      actor,
      [...records.values()].map((r) => r.employeeId),
    );
    return rows.map((c) => {
      const record = records.get(c.attendanceId)!;
      const state = stateOf(c, record.employeeId);
      return {
        id: c.id,
        attendanceId: c.attendanceId,
        workDate: record.workDate,
        employee: employees.get(record.employeeId)!,
        requestedBy: c.requestedBy,
        reason: c.reason,
        current: { checkInAt: record.checkInAt.toISOString(), checkOutAt: iso(record.checkOutAt) },
        proposedCheckInAt: iso(c.proposedCheckInAt),
        proposedCheckOutAt: iso(c.proposedCheckOutAt),
        status: c.status,
        hrApprovedBy: c.hrApprovedBy,
        hrApprovedAt: iso(c.hrApprovedAt),
        itApprovedBy: c.itApprovedBy,
        itApprovedAt: iso(c.itApprovedAt),
        rejectedBy: c.rejectedBy,
        rejectedAt: iso(c.rejectedAt),
        rejectionNote: c.rejectionNote,
        appliedAt: iso(c.appliedAt),
        createdAt: c.createdAt.toISOString(),
        awaiting: awaiting(state),
        canDecide: canDecide(state, actor),
      };
    });
  }
}
