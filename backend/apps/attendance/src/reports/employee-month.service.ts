import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import {
  appError,
  assertAdmin,
  type Actor,
  type AttendanceDto,
  type EmployeeMonth,
  type EmployeeMonthQuery,
} from '@remcheck/contracts';
import { CLOCK, wibDate, type Clock } from '@remcheck/common';
import { Attendance, LeaveRequest } from '../entities.js';
import { toAttendanceDto } from '../attendance/attendance.mapper.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { EmployeeDirectory } from '../peers/employee-directory.js';
import { classifyMonth, monthBounds } from './employee-month.js';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

@Injectable()
export class EmployeeMonthService {
  constructor(
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @InjectRepository(LeaveRequest) private readonly leave: Repository<LeaveRequest>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly directory: EmployeeDirectory,
    private readonly holidays: HolidaysService,
  ) {}

  async month(actor: Actor, { employeeId, month }: EmployeeMonthQuery): Promise<EmployeeMonth> {
    assertAdmin(actor, 'view an employee’s attendance');
    if (typeof month !== 'string' || !MONTH.test(month) || month < '2000-01') {
      throw appError('VALIDATION', 400, 'Choose a month as YYYY-MM');
    }
    const today = wibDate(this.clock());
    const { from, to } = monthBounds(month);
    const [roster, records, leave, holidays] = await Promise.all([
      this.directory.roster(actor, { from, to, employeeId }),
      this.attendances.findBy({ employeeId, workDate: Between(from, to) }),
      this.leave.findBy({
        employeeId,
        status: 'APPROVED',
        startDate: LessThanOrEqual(to),
        endDate: MoreThanOrEqual(from),
      }),
      this.holidays.namesBetween(from, to),
    ]);
    // Off the roster for the whole month: hired later or gone before it began.
    const tenure = roster[0] ?? { hireDate: '9999-12-31', leftOn: null };
    const days = classifyMonth<AttendanceDto>({
      month,
      today,
      holidays,
      tenure,
      records: new Map(records.map((r) => [r.workDate, toAttendanceDto(r, today)])),
      leave: leave.map(({ type, startDate, endDate }) => ({ type, startDate, endDate })),
    });
    return { month, days };
  }
}
