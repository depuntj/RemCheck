import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import {
  appError,
  assertAdmin,
  type Actor,
  type YearlyReport,
  type YearlyReportQuery,
} from '@remcheck/contracts';
import { CLOCK, wibDate, type Clock } from '@remcheck/common';
import { Attendance, LeaveRequest } from '../entities.js';
import { workedMinutes } from '../attendance/attendance.mapper.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { datesBetween } from '../leave/leave-rules.js';
import { EmployeeDirectory } from '../peers/employee-directory.js';
import { yearlyCsv } from './csv.js';
import { tallyYear, type DayRecord, type LeaveSpan } from './yearly-tally.js';

const FIRST_YEAR = 2000;

const groupBy = <T>(items: T[], key: (item: T) => string) => {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
};

@Injectable()
export class YearlyReportService {
  constructor(
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @InjectRepository(LeaveRequest) private readonly leave: Repository<LeaveRequest>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly directory: EmployeeDirectory,
    private readonly holidays: HolidaysService,
  ) {}

  async report(
    actor: Actor,
    { year, departmentId, employeeId }: YearlyReportQuery,
  ): Promise<YearlyReport> {
    assertAdmin(actor, 'view the yearly report');
    const today = wibDate(this.clock());
    const thisYear = Number(today.slice(0, 4));
    if (!Number.isInteger(year) || year < FIRST_YEAR || year > thisYear) {
      throw appError('VALIDATION', 400, `Choose a year from ${FIRST_YEAR} to ${thisYear}`);
    }
    const from = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const through = yearEnd < today ? yearEnd : today;

    const roster = await this.directory.roster(actor, {
      from,
      to: through,
      departmentId,
      employeeId,
    });
    if (roster.length === 0) return { year, through, rows: [] };
    const ids = roster.map((e) => e.id);
    const [records, leave, holidays] = await Promise.all([
      this.attendances.findBy({ employeeId: In(ids), workDate: Between(from, through) }),
      this.leave.findBy({
        employeeId: In(ids),
        status: 'APPROVED',
        startDate: LessThanOrEqual(through),
        endDate: MoreThanOrEqual(from),
      }),
      this.holidays.holidayDates(datesBetween(from, yearEnd)),
    ]);
    const recordsOf = groupBy(records, (r) => r.employeeId);
    const leaveOf = groupBy(leave, (l) => l.employeeId);

    const rows = roster
      .map(({ hireDate, leftOn, ...employee }) => ({
        employee,
        ...tallyYear({
          year,
          today,
          holidays,
          tenure: { hireDate, leftOn },
          records: (recordsOf.get(employee.id) ?? []).map(toDayRecord),
          leave: (leaveOf.get(employee.id) ?? []).map(
            ({ type, startDate, endDate }): LeaveSpan => ({ type, startDate, endDate }),
          ),
        }),
      }))
      .sort((a, b) => a.employee.fullName.localeCompare(b.employee.fullName));
    return { year, through, rows };
  }

  async exportCsv(actor: Actor, query: YearlyReportQuery): Promise<{ csv: string }> {
    return { csv: yearlyCsv(await this.report(actor, query)) };
  }
}

function toDayRecord(a: Attendance): DayRecord {
  return {
    workDate: a.workDate,
    dayType: a.dayType,
    isLate: a.isLate,
    isShortHours: a.isShortHours,
    hasCheckOut: a.checkOutAt !== null,
    workedMinutes: workedMinutes(a),
    overtimeStatus: a.overtimeStatus,
  };
}
