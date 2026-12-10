import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThanOrEqual, MoreThanOrEqual, Not, Repository } from 'typeorm';
import {
  appError,
  assertAdmin,
  LEAVE_TYPES,
  type Actor,
  type LeaveDecision,
  type LeaveDto,
  type LeaveListQuery,
  type LeaveOnDay,
  type LeaveRequestInput,
  type LeaveStatus,
  type MyLeave,
} from '@remcheck/contracts';
import { CLOCK, wibDate, type Clock } from '@remcheck/common';
import { Attendance, LeaveRequest } from '../entities.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { EmployeeDirectory } from '../peers/employee-directory.js';
import {
  annualBalance,
  assertLeaveRange,
  datesBetween,
  isCancellable,
  overlaps,
  workingDays,
} from './leave-rules.js';

const LIST_LIMIT = 200;
const LOCK = { mode: 'pessimistic_write' } as const;
/** Statuses that hold days: they block overlapping requests and count against the allowance. */
const HOLDING: LeaveStatus[] = ['PENDING', 'APPROVED'];

const iso = (date: Date | null) => (date ? date.toISOString() : null);

/** Only HR decides leave; IT admins can see it but have no say. */
function assertHr(actor: Actor): void {
  if (actor.role !== 'HR_ADMIN') throw appError('FORBIDDEN', 403, 'Only HR admins decide leave');
}

@Injectable()
export class LeaveService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(LeaveRequest) private readonly leave: Repository<LeaveRequest>,
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly holidays: HolidaysService,
    private readonly employees: EmployeeDirectory,
  ) {}

  async request(actor: Actor, input: LeaveRequestInput): Promise<LeaveDto> {
    if (!LEAVE_TYPES.includes(input.type)) {
      throw appError('VALIDATION', 400, 'Choose annual, sick or personal leave');
    }
    const reason = input.reason?.trim();
    if (!reason) throw appError('VALIDATION', 400, 'Give a reason for the leave');
    const { startDate, endDate } = input;
    const today = this.today();
    assertLeaveRange(startDate, endDate, today);

    const range = datesBetween(startDate, endDate);
    const days = workingDays(startDate, endDate, await this.holidays.holidayDates(range));
    if (days.length === 0) {
      throw appError('VALIDATION', 400, 'The dates hold no working day, so no leave is needed');
    }
    const mine = await this.leave.findBy({ employeeId: actor.employeeId, status: In(HOLDING) });
    if (mine.some((other) => overlaps(other, { startDate, endDate }))) {
      throw appError('LEAVE_OVERLAP', 409, 'You already have leave on some of these days');
    }
    await this.assertNoAttendance(actor.employeeId, days);
    if (input.type === 'ANNUAL') {
      const allowance = await this.employees.leaveAllowance(actor, actor.employeeId);
      const { remaining } = annualBalance(Number(startDate.slice(0, 4)), allowance, mine);
      if (days.length > remaining) {
        throw appError(
          'LEAVE_QUOTA_EXCEEDED',
          422,
          `This needs ${days.length} days of annual leave and ${remaining} are left`,
          { needed: days.length, remaining },
        );
      }
    }

    const created = this.leave.create({
      employeeId: actor.employeeId,
      type: input.type,
      startDate,
      endDate,
      days: days.length,
      reason,
      status: 'PENDING',
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
    });
    await this.leave.save(created);
    return this.one(actor, created);
  }

  async mine(actor: Actor): Promise<MyLeave> {
    const [rows, allowance] = await Promise.all([
      this.leave.find({
        where: { employeeId: actor.employeeId },
        order: { startDate: 'DESC' },
        take: LIST_LIMIT,
      }),
      this.employees.leaveAllowance(actor, actor.employeeId),
    ]);
    const year = Number(this.today().slice(0, 4));
    return {
      balance: annualBalance(year, allowance, rows),
      requests: await this.toDtos(actor, rows),
    };
  }

  async list(actor: Actor, { status = 'PENDING' }: LeaveListQuery): Promise<LeaveDto[]> {
    assertAdmin(actor, 'see everyone’s leave');
    const rows = await this.leave.find({
      where: { status },
      // Waiting requests read soonest-first; decided ones newest-first.
      order: status === 'PENDING' ? { startDate: 'ASC' } : { startDate: 'DESC' },
      take: LIST_LIMIT,
    });
    return this.toDtos(actor, rows);
  }

  /** What the caller can act on: HR sees everyone else's waiting requests, others none. */
  async pendingCount(actor: Actor): Promise<{ count: number }> {
    if (actor.role !== 'HR_ADMIN') return { count: 0 };
    const count = await this.leave.countBy({
      status: 'PENDING',
      employeeId: Not(actor.employeeId),
    });
    return { count };
  }

  approve(actor: Actor, { id, note }: LeaveDecision): Promise<LeaveDto> {
    return this.decide(actor, id, 'APPROVED', note?.trim() || null);
  }

  reject(actor: Actor, { id, note }: LeaveDecision): Promise<LeaveDto> {
    const reason = note?.trim();
    if (!reason) throw appError('VALIDATION', 400, 'Say why the leave is rejected');
    return this.decide(actor, id, 'REJECTED', reason);
  }

  async cancel(actor: Actor, { id }: { id: string }): Promise<LeaveDto> {
    const today = this.today();
    const row = await this.db.transaction(async (tx) => {
      const leave = await tx.getRepository(LeaveRequest).findOne({ where: { id }, lock: LOCK });
      // Someone else's id answers like a missing one, so ids cannot be probed.
      if (!leave || leave.employeeId !== actor.employeeId) {
        throw appError('NOT_FOUND', 404, 'Leave request not found');
      }
      if (!isCancellable(leave, today)) {
        throw appError(
          'CONFLICT',
          409,
          'Only waiting leave, or leave that has not started, can be withdrawn',
        );
      }
      leave.status = 'CANCELLED';
      return tx.getRepository(LeaveRequest).save(leave);
    });
    return this.one(actor, row);
  }

  /** Approved leave covering `date` for each of `employeeIds` that has some. */
  async approvedOn(employeeIds: string[], date: string): Promise<Map<string, LeaveOnDay>> {
    if (employeeIds.length === 0) return new Map();
    const rows = await this.leave.findBy({
      employeeId: In(employeeIds),
      status: 'APPROVED',
      startDate: LessThanOrEqual(date),
      endDate: MoreThanOrEqual(date),
    });
    return new Map(
      rows.map((l) => [
        l.employeeId,
        { id: l.id, type: l.type, startDate: l.startDate, endDate: l.endDate },
      ]),
    );
  }

  async approvedEmployeesOn(date: string): Promise<string[]> {
    const rows = await this.leave.find({
      select: { employeeId: true },
      where: {
        status: 'APPROVED',
        startDate: LessThanOrEqual(date),
        endDate: MoreThanOrEqual(date),
      },
    });
    return [...new Set(rows.map((r) => r.employeeId))];
  }

  countPending(): Promise<number> {
    return this.leave.countBy({ status: 'PENDING' });
  }

  private async decide(
    actor: Actor,
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    note: string | null,
  ): Promise<LeaveDto> {
    assertHr(actor);
    const row = await this.db.transaction(async (tx) => {
      const leave = await tx.getRepository(LeaveRequest).findOne({ where: { id }, lock: LOCK });
      if (!leave) throw appError('NOT_FOUND', 404, 'Leave request not found');
      if (leave.employeeId === actor.employeeId) {
        throw appError('SELF_APPROVAL', 403, 'Another HR admin decides your own leave');
      }
      if (leave.status !== 'PENDING') {
        throw appError('NOT_PENDING', 409, 'This leave request has already been decided');
      }
      if (decision === 'APPROVED') {
        // A check-in made while the request waited would sit on a leave day.
        const range = datesBetween(leave.startDate, leave.endDate);
        await this.assertNoAttendance(
          leave.employeeId,
          workingDays(leave.startDate, leave.endDate, await this.holidays.holidayDates(range)),
        );
      }
      Object.assign(leave, {
        status: decision,
        decidedBy: actor.userId,
        decidedAt: this.clock(),
        decisionNote: note,
      });
      return tx.getRepository(LeaveRequest).save(leave);
    });
    return this.one(actor, row);
  }

  private async assertNoAttendance(employeeId: string, days: string[]): Promise<void> {
    if (days.length === 0) return;
    const worked = await this.attendances.find({
      select: { workDate: true },
      where: { employeeId, workDate: In(days) },
      order: { workDate: 'ASC' },
    });
    if (worked.length) {
      throw appError(
        'CONFLICT',
        409,
        `There is already attendance on ${worked.map((a) => a.workDate).join(', ')}`,
        { dates: worked.map((a) => a.workDate) },
      );
    }
  }

  private today(): string {
    return wibDate(this.clock());
  }

  private async one(actor: Actor, row: LeaveRequest): Promise<LeaveDto> {
    const [dto] = await this.toDtos(actor, [row]);
    return dto;
  }

  private async toDtos(actor: Actor, rows: LeaveRequest[]): Promise<LeaveDto[]> {
    if (rows.length === 0) return [];
    const employees = await this.employees.summaries(
      actor,
      rows.map((r) => r.employeeId),
    );
    const today = this.today();
    return rows.map((l) => ({
      id: l.id,
      employee: employees.get(l.employeeId)!,
      type: l.type,
      startDate: l.startDate,
      endDate: l.endDate,
      days: l.days,
      reason: l.reason,
      status: l.status,
      decidedBy: l.decidedBy,
      decidedAt: iso(l.decidedAt),
      decisionNote: l.decisionNote,
      createdAt: l.createdAt.toISOString(),
      canDecide:
        actor.role === 'HR_ADMIN' && l.status === 'PENDING' && l.employeeId !== actor.employeeId,
      canCancel: l.employeeId === actor.employeeId && isCancellable(l, today),
    }));
  }
}
