import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, type SelectQueryBuilder } from 'typeorm';
import {
  appError,
  assertAdmin,
  isAdmin,
  type Actor,
  type AttendanceDetail,
  type AttendanceListQuery,
  type AttendanceRow,
  type Page,
  type PhotoPayload,
  type PhotoRef,
} from '@remcheck/contracts';
import { addDays, CLOCK, wibDate, type Clock } from '@remcheck/common';
import { toAttendanceDto } from '../attendance/attendance.mapper.js';
import { EmployeeDirectory } from '../peers/employee-directory.js';
import { Attendance, AttendanceRevision } from '../entities.js';
import { PhotoStore } from '../photos/photo-store.js';
import { toCsv } from './csv.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;
const MAX_PAGE_SIZE = 100;
const MAX_EXPORT_ROWS = 10_000;

const missingEmployee = (id: string) => ({
  id,
  employeeNumber: '-',
  fullName: 'Karyawan tidak dikenal',
  departmentId: '',
  departmentName: '-',
  positionName: '-',
  isDeleted: true,
});

@Injectable()
export class AttendanceQueryService {
  constructor(
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @InjectRepository(AttendanceRevision)
    private readonly revisions: Repository<AttendanceRevision>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly directory: EmployeeDirectory,
    private readonly photos: PhotoStore,
  ) {}

  async list(actor: Actor, query: AttendanceListQuery): Promise<Page<AttendanceRow>> {
    assertAdmin(actor, 'view attendance');
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? 20));
    const qb = await this.filtered(actor, query);
    if (!qb) return { items: [], total: 0, page, pageSize };
    const [rows, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return { items: await this.withEmployees(actor, rows), total, page, pageSize };
  }

  async exportCsv(actor: Actor, query: AttendanceListQuery): Promise<{ csv: string }> {
    assertAdmin(actor, 'export attendance');
    const qb = await this.filtered(actor, query);
    const rows = qb ? await qb.take(MAX_EXPORT_ROWS).getMany() : [];
    return { csv: toCsv(await this.withEmployees(actor, rows)) };
  }

  async get(actor: Actor, id: string): Promise<AttendanceDetail> {
    const record = await this.visible(actor, id);
    const [[row], revisions] = await Promise.all([
      this.withEmployees(actor, [record]),
      this.revisions.find({ where: { attendanceId: id }, order: { changedAt: 'ASC' } }),
    ]);
    return {
      ...row,
      revisions: revisions.map((r) => ({
        id: r.id,
        correctionId: r.correctionId,
        field: r.field,
        oldValue: r.oldValue,
        newValue: r.newValue,
        changedAt: r.changedAt.toISOString(),
      })),
    };
  }

  async photo(actor: Actor, { id, kind }: PhotoRef): Promise<PhotoPayload> {
    const record = await this.visible(actor, id);
    const key = kind === 'in' ? record.checkInPhoto : record.checkOutPhoto;
    if (!key) throw appError('NOT_FOUND', 404, 'Photo not found');
    const { bytes, mime } = await this.photos.read(key);
    return { base64: bytes.toString('base64'), mime };
  }

  /** Employees see only their own records; anything else looks like it does not exist. */
  private async visible(actor: Actor, id: string): Promise<Attendance> {
    const record = await this.attendances.findOneBy({ id });
    if (!record || (!isAdmin(actor.role) && record.employeeId !== actor.employeeId)) {
      throw appError('NOT_FOUND', 404, 'Attendance not found');
    }
    return record;
  }

  private async filtered(
    actor: Actor,
    { from, to, departmentId, employeeId, status }: AttendanceListQuery,
  ): Promise<SelectQueryBuilder<Attendance> | null> {
    if (!DATE.test(from) || !DATE.test(to) || from > to) {
      throw appError('VALIDATION', 400, 'Choose a valid date range');
    }
    if (addDays(from, MAX_RANGE_DAYS) < to) {
      throw appError('VALIDATION', 400, `The range can be at most ${MAX_RANGE_DAYS} days`);
    }
    const qb = this.attendances
      .createQueryBuilder('a')
      .where('a.work_date BETWEEN :from AND :to', { from, to })
      .orderBy('a.work_date', 'DESC')
      .addOrderBy('a.check_in_at', 'DESC');
    if (employeeId) qb.andWhere('a.employee_id = :employeeId', { employeeId });
    if (departmentId) {
      const ids = await this.directory.activeIds(actor, departmentId);
      if (ids.length === 0) return null;
      qb.andWhere('a.employee_id IN (:...ids)', { ids });
    }
    switch (status) {
      case 'late':
        qb.andWhere('a.is_late = :yes', { yes: true });
        break;
      case 'short':
        qb.andWhere('a.is_short_hours = :yes', { yes: true });
        break;
      case 'missing':
        qb.andWhere('a.check_out_at IS NULL AND a.work_date < :today', {
          today: wibDate(this.clock()),
        });
        break;
      case 'overtime':
        qb.andWhere('a.overtime_status IS NOT NULL');
        break;
      case 'corrected':
        qb.andWhere('a.is_corrected = :yes', { yes: true });
        break;
    }
    return qb;
  }

  async withEmployees(actor: Actor, rows: Attendance[]): Promise<AttendanceRow[]> {
    const employees = await this.directory.summaries(
      actor,
      rows.map((r) => r.employeeId),
    );
    const today = wibDate(this.clock());
    return rows.map((row) => ({
      ...toAttendanceDto(row, today),
      employee: employees.get(row.employeeId) ?? missingEmployee(row.employeeId),
    }));
  }
}
