import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { appError, assertAdmin, type Actor, type Dashboard } from '@remcheck/contracts';
import { classifyDay, CLOCK, wibDate, type Clock } from '@remcheck/common';
import { EmployeeDirectory } from '../peers/employee-directory.js';
import { Attendance, Correction } from '../entities.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { LeaveService } from '../leave/leave.service.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @InjectRepository(Correction) private readonly corrections: Repository<Correction>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly directory: EmployeeDirectory,
    private readonly holidays: HolidaysService,
    private readonly leave: LeaveService,
  ) {}

  async summary(actor: Actor, { date }: { date?: string }): Promise<Dashboard> {
    assertAdmin(actor, 'view the dashboard');
    const day = date ?? wibDate(this.clock());
    if (!DATE.test(day)) throw appError('VALIDATION', 400, 'Choose a valid date');
    const [
      dayType,
      records,
      activeIds,
      overtimePending,
      correctionsPending,
      leaveIds,
      leavePending,
    ] = await Promise.all([
      this.holidays.holidayDates([day]).then((dates) => classifyDay(day, dates)),
      this.attendances.find({
        select: { employeeId: true, isLate: true },
        where: { workDate: day },
      }),
      this.directory.activeIds(actor),
      this.attendances.countBy({ overtimeStatus: 'PENDING' }),
      this.corrections.countBy({ status: 'PENDING' }),
      this.leave.approvedEmployeesOn(day),
      this.leave.countPending(),
    ]);
    const checkedIn = new Set(records.map((r) => r.employeeId));
    // Nobody is expected on weekends or holidays, so nobody is missing either.
    const active = new Set(activeIds);
    const onLeaveIds = leaveIds.filter((id) => active.has(id));
    const away = new Set([...checkedIn, ...onLeaveIds]);
    const absentIds = dayType === 'WORKDAY' ? activeIds.filter((id) => !away.has(id)) : [];
    const people = await this.directory.summaries(actor, [...absentIds, ...onLeaveIds]);
    const byName = (ids: string[]) =>
      ids.map((id) => people.get(id)!).sort((a, b) => a.fullName.localeCompare(b.fullName));
    return {
      date: day,
      dayType,
      activeEmployees: activeIds.length,
      present: records.length,
      late: records.filter((r) => r.isLate).length,
      notCheckedIn: byName(absentIds),
      onLeave: byName(onLeaveIds),
      overtimePending,
      correctionsPending,
      leavePending,
    };
  }
}
