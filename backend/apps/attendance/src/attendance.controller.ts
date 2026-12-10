import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  P,
  type AttendanceListQuery,
  type CheckRequest,
  type CorrectionDecision,
  type CorrectionListQuery,
  type CorrectionRequest,
  type PhotoRef,
  type DateRange,
  type HolidayInput,
  type HolidayListQuery,
  type IdRef,
  type LeaveDecision,
  type LeaveListQuery,
  type LeaveRequestInput,
  type Msg,
  type EmployeeMonthQuery,
  type YearlyReportQuery,
  type OvertimeListQuery,
  type OvertimeReviewRequest,
} from '@remcheck/contracts';
import { AttendanceService } from './attendance/attendance.service.js';
import { CorrectionsService } from './corrections/corrections.service.js';
import { HolidaysService } from './holidays/holidays.service.js';
import { LeaveService } from './leave/leave.service.js';
import { OvertimeService } from './overtime/overtime.service.js';
import { AttendanceQueryService } from './reports/attendance-query.service.js';
import { DashboardService } from './reports/dashboard.service.js';
import { EmployeeMonthService } from './reports/employee-month.service.js';
import { YearlyReportService } from './reports/yearly-report.service.js';

const ok = { ok: true };

@Controller()
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly holidays: HolidaysService,
    private readonly query: AttendanceQueryService,
    private readonly dashboards: DashboardService,
    private readonly yearly: YearlyReportService,
    private readonly employeeMonths: EmployeeMonthService,
    private readonly overtime: OvertimeService,
    private readonly corrections: CorrectionsService,
    private readonly leave: LeaveService,
  ) {}

  @MessagePattern(P.ATTENDANCE_TODAY)
  today(@Payload() { actor }: Msg<unknown>) {
    return this.attendance.today(actor);
  }

  @MessagePattern(P.ATTENDANCE_CHECK_IN)
  checkIn(@Payload() { actor, data }: Msg<CheckRequest>) {
    return this.attendance.checkIn(actor, data);
  }

  @MessagePattern(P.ATTENDANCE_CHECK_OUT)
  checkOut(@Payload() { actor, data }: Msg<CheckRequest>) {
    return this.attendance.checkOut(actor, data);
  }

  @MessagePattern(P.ATTENDANCE_HISTORY)
  history(@Payload() { actor, data }: Msg<DateRange>) {
    return this.attendance.history(actor, data);
  }

  @MessagePattern(P.ATTENDANCE_LIST)
  list(@Payload() { actor, data }: Msg<AttendanceListQuery>) {
    return this.query.list(actor, data);
  }

  @MessagePattern(P.ATTENDANCE_EXPORT)
  exportCsv(@Payload() { actor, data }: Msg<AttendanceListQuery>) {
    return this.query.exportCsv(actor, data);
  }

  @MessagePattern(P.ATTENDANCE_GET)
  get(@Payload() { actor, data }: Msg<IdRef>) {
    return this.query.get(actor, data.id);
  }

  @MessagePattern(P.ATTENDANCE_PHOTO)
  photo(@Payload() { actor, data }: Msg<PhotoRef>) {
    return this.query.photo(actor, data);
  }

  @MessagePattern(P.ATTENDANCE_DASHBOARD)
  dashboard(@Payload() { actor, data }: Msg<{ date?: string }>) {
    return this.dashboards.summary(actor, data ?? {});
  }

  @MessagePattern(P.REPORT_YEARLY)
  yearlyReport(@Payload() { actor, data }: Msg<YearlyReportQuery>) {
    return this.yearly.report(actor, data);
  }

  @MessagePattern(P.REPORT_YEARLY_EXPORT)
  yearlyExport(@Payload() { actor, data }: Msg<YearlyReportQuery>) {
    return this.yearly.exportCsv(actor, data);
  }

  @MessagePattern(P.REPORT_EMPLOYEE_MONTH)
  employeeMonth(@Payload() { actor, data }: Msg<EmployeeMonthQuery>) {
    return this.employeeMonths.month(actor, data);
  }

  @MessagePattern(P.OVERTIME_LIST)
  listOvertime(@Payload() { actor, data }: Msg<OvertimeListQuery>) {
    return this.overtime.list(actor, data);
  }

  @MessagePattern(P.OVERTIME_REVIEW)
  reviewOvertime(@Payload() { actor, data }: Msg<OvertimeReviewRequest>) {
    return this.overtime.review(actor, data);
  }

  @MessagePattern(P.CORRECTIONS_CREATE)
  requestCorrection(@Payload() { actor, data }: Msg<CorrectionRequest>) {
    return this.corrections.create(actor, data);
  }

  @MessagePattern(P.CORRECTIONS_MINE)
  myCorrections(@Payload() { actor }: Msg<unknown>) {
    return this.corrections.mine(actor);
  }

  @MessagePattern(P.CORRECTIONS_INBOX)
  correctionInbox(@Payload() { actor, data }: Msg<CorrectionListQuery>) {
    return this.corrections.inbox(actor, data ?? {});
  }

  @MessagePattern(P.CORRECTIONS_PENDING_COUNT)
  pendingCorrections(@Payload() { actor }: Msg<unknown>) {
    return this.corrections.pendingCount(actor);
  }

  @MessagePattern(P.CORRECTIONS_APPROVE)
  approveCorrection(@Payload() { actor, data }: Msg<CorrectionDecision>) {
    return this.corrections.approve(actor, data);
  }

  @MessagePattern(P.CORRECTIONS_REJECT)
  rejectCorrection(@Payload() { actor, data }: Msg<CorrectionDecision>) {
    return this.corrections.reject(actor, data);
  }

  @MessagePattern(P.LEAVE_REQUEST)
  requestLeave(@Payload() { actor, data }: Msg<LeaveRequestInput>) {
    return this.leave.request(actor, data);
  }

  @MessagePattern(P.LEAVE_MINE)
  myLeave(@Payload() { actor }: Msg<unknown>) {
    return this.leave.mine(actor);
  }

  @MessagePattern(P.LEAVE_LIST)
  listLeave(@Payload() { actor, data }: Msg<LeaveListQuery>) {
    return this.leave.list(actor, data ?? {});
  }

  @MessagePattern(P.LEAVE_PENDING_COUNT)
  pendingLeave(@Payload() { actor }: Msg<unknown>) {
    return this.leave.pendingCount(actor);
  }

  @MessagePattern(P.LEAVE_APPROVE)
  approveLeave(@Payload() { actor, data }: Msg<LeaveDecision>) {
    return this.leave.approve(actor, data);
  }

  @MessagePattern(P.LEAVE_REJECT)
  rejectLeave(@Payload() { actor, data }: Msg<LeaveDecision>) {
    return this.leave.reject(actor, data);
  }

  @MessagePattern(P.LEAVE_CANCEL)
  cancelLeave(@Payload() { actor, data }: Msg<IdRef>) {
    return this.leave.cancel(actor, data);
  }

  @MessagePattern(P.HOLIDAYS_LIST)
  listHolidays(@Payload() { data }: Msg<HolidayListQuery>) {
    return this.holidays.list(data);
  }

  @MessagePattern(P.HOLIDAYS_CREATE)
  createHoliday(@Payload() { actor, data }: Msg<HolidayInput>) {
    return this.holidays.create(actor, data);
  }

  @MessagePattern(P.HOLIDAYS_UPDATE)
  updateHoliday(@Payload() { actor, data }: Msg<IdRef & HolidayInput>) {
    return this.holidays.update(actor, data);
  }

  @MessagePattern(P.HOLIDAYS_DELETE)
  async deleteHoliday(@Payload() { actor, data }: Msg<IdRef>) {
    await this.holidays.remove(actor, data);
    return ok;
  }
}
