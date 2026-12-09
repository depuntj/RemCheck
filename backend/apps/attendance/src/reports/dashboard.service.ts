import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { appError, assertAdmin, type Actor, type Dashboard } from '@remcheck/contracts';
import { CLOCK, wibDate, type Clock } from '@remcheck/common';
import { EmployeeDirectory } from '../peers/employee-directory.js';
import { Attendance, Correction } from '../entities.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { classifyDay } from '../rules/attendance-rules.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @InjectRepository(Correction) private readonly corrections: Repository<Correction>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly directory: EmployeeDirectory,
    private readonly holidays: HolidaysService,
  ) {}

  async summary(actor: Actor, { date }: { date?: string }): Promise<Dashboard> {
    assertAdmin(actor, 'view the dashboard');
    const day = date ?? wibDate(this.clock());
    if (!DATE.test(day)) throw appError('VALIDATION', 400, 'Choose a valid date');
    const [dayType, records, activeIds, overtimePending, correctionsPending] = await Promise.all([
      this.holidays.holidayDates([day]).then((dates) => classifyDay(day, dates)),
      this.attendances.find({
        select: { employeeId: true, isLate: true },
        where: { workDate: day },
      }),
      this.directory.activeIds(actor),
      this.attendances.countBy({ overtimeStatus: 'PENDING' }),
      this.corrections.countBy({ status: 'PENDING' }),
    ]);
    const checkedIn = new Set(records.map((r) => r.employeeId));
    // Nobody is expected on weekends or holidays, so nobody is missing either.
    const absentIds = dayType === 'WORKDAY' ? activeIds.filter((id) => !checkedIn.has(id)) : [];
    const absent = await this.directory.summaries(actor, absentIds);
    return {
      date: day,
      dayType,
      activeEmployees: activeIds.length,
      present: records.length,
      late: records.filter((r) => r.isLate).length,
      notCheckedIn: [...absent.values()].sort((a, b) => a.fullName.localeCompare(b.fullName)),
      overtimePending,
      correctionsPending,
    };
  }
}
