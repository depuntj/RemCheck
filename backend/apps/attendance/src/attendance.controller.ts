import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  P,
  type CheckRequest,
  type DateRange,
  type HolidayInput,
  type HolidayListQuery,
  type IdRef,
  type Msg,
} from '@remcheck/contracts';
import { AttendanceService } from './attendance/attendance.service.js';
import { HolidaysService } from './holidays/holidays.service.js';

const ok = { ok: true };

@Controller()
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly holidays: HolidaysService,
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
