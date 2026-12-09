import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import {
  appError,
  assertAdmin,
  type Actor,
  type AttendanceRow,
  type OvertimeListQuery,
  type OvertimeReviewRequest,
  type Page,
} from '@remcheck/contracts';
import { CLOCK, type Clock } from '@remcheck/common';
import { Attendance } from '../entities.js';
import { AttendanceQueryService } from '../reports/attendance-query.service.js';

const MAX_PAGE_SIZE = 100;

@Injectable()
export class OvertimeService {
  constructor(
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly query: AttendanceQueryService,
  ) {}

  async list(actor: Actor, { status, page = 1, pageSize = 20 }: OvertimeListQuery) {
    assertAdmin(actor, 'review overtime');
    const size = Math.min(MAX_PAGE_SIZE, Math.max(1, pageSize));
    const [rows, total] = await this.attendances.findAndCount({
      where: { overtimeStatus: status ?? Not(IsNull()) },
      order: { workDate: 'DESC', checkInAt: 'DESC' },
      skip: (Math.max(1, page) - 1) * size,
      take: size,
    });
    const items = await this.query.withEmployees(actor, rows);
    return { items, total, page: Math.max(1, page), pageSize: size } satisfies Page<AttendanceRow>;
  }

  /** The latest decision wins, so a reviewer can change their mind. */
  async review(
    actor: Actor,
    { attendanceId, decision, note }: OvertimeReviewRequest,
  ): Promise<AttendanceRow> {
    assertAdmin(actor, 'review overtime');
    const record = await this.attendances.findOneBy({ id: attendanceId });
    if (!record) throw appError('NOT_FOUND', 404, 'Attendance not found');
    if (record.overtimeStatus === null) {
      throw appError('CONFLICT', 409, 'Only weekend and holiday work needs an overtime review');
    }
    if (record.employeeId === actor.employeeId) {
      throw appError('SELF_APPROVAL', 403, 'Someone else must review your overtime');
    }
    Object.assign(record, {
      overtimeStatus: decision,
      overtimeReviewedBy: actor.userId,
      overtimeReviewedAt: this.clock(),
      overtimeNote: note?.trim() || null,
    });
    await this.attendances.save(record);
    const [row] = await this.query.withEmployees(actor, [record]);
    return row;
  }
}
