import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, IsNull, Repository } from 'typeorm';
import {
  appError,
  type Actor,
  type AttendanceDto,
  type CheckRequest,
  type DateRange,
  type TodayView,
} from '@remcheck/contracts';
import {
  addDays,
  classifyDay,
  CLOCK,
  isDuplicateKey,
  isLate,
  isShortHours,
  overtimeStatusFor,
  wibDate,
  wibMinuteOfDay,
  type Clock,
  type DayType,
} from '@remcheck/common';
import { Attendance } from '../entities.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { LeaveService } from '../leave/leave.service.js';
import { EmployeeDirectory } from '../peers/employee-directory.js';
import { PhotoStore } from '../photos/photo-store.js';
import { toAttendanceDto } from './attendance.mapper.js';

const MAX_HISTORY_DAYS = 92;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

interface Location {
  lat: string;
  lng: string;
  accuracyM: number | null;
}

function locationOf({ lat, lng, accuracyM }: CheckRequest): Location | null {
  if (lat === undefined && lng === undefined) return null;
  const valid =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;
  if (!valid) throw appError('VALIDATION', 400, 'Send both latitude and longitude, or neither');
  return {
    lat: lat.toFixed(6),
    lng: lng.toFixed(6),
    accuracyM: accuracyM === undefined ? null : Math.round(accuracyM),
  };
}

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly directory: EmployeeDirectory,
    private readonly holidays: HolidaysService,
    private readonly photos: PhotoStore,
    private readonly leave: LeaveService,
  ) {}

  async today(actor: Actor): Promise<TodayView> {
    const workDate = wibDate(this.clock());
    const [effective, dayType, record, leave] = await Promise.all([
      this.directory.effectiveSchedule(actor, actor.employeeId),
      this.dayTypeOf(workDate),
      this.attendances.findOneBy({ employeeId: actor.employeeId, workDate }),
      this.leave.approvedOn([actor.employeeId], workDate),
    ]);
    return {
      workDate,
      dayType,
      schedule: record ? toAttendanceDto(record, workDate).schedule : effective.schedule,
      scheduleName: effective.scheduleName,
      locationRequired: effective.locationRequired,
      record: record ? toAttendanceDto(record, workDate) : null,
      state: !record ? 'NOT_STARTED' : record.checkOutAt ? 'DONE' : 'CHECKED_IN',
      leave: leave.get(actor.employeeId) ?? null,
    };
  }

  async checkIn(actor: Actor, request: CheckRequest): Promise<AttendanceDto> {
    const bytes = Buffer.from(request.photoBase64 ?? '', 'base64');
    const photoKey = this.photos.keyFor(bytes);
    const location = locationOf(request);
    const now = this.clock();
    const workDate = wibDate(now);
    const [{ schedule, locationRequired }, dayType, leave] = await Promise.all([
      this.directory.effectiveSchedule(actor, actor.employeeId),
      this.dayTypeOf(workDate),
      this.leave.approvedOn([actor.employeeId], workDate),
    ]);
    if (leave.size) {
      throw appError('ON_LEAVE', 409, 'You are on approved leave today, so check-in is closed');
    }
    if (locationRequired && !location) {
      throw appError('LOCATION_REQUIRED', 422, 'Turn on location to check in');
    }
    const record = this.attendances.create({
      employeeId: actor.employeeId,
      workDate,
      checkInAt: now,
      checkInPhoto: photoKey,
      checkInLat: location?.lat ?? null,
      checkInLng: location?.lng ?? null,
      checkInAccuracyM: location?.accuracyM ?? null,
      checkOutAt: null,
      checkOutPhoto: null,
      checkOutLat: null,
      checkOutLng: null,
      checkOutAccuracyM: null,
      dayType,
      ...schedule,
      isLate: isLate(wibMinuteOfDay(now), schedule, dayType),
      isShortHours: null,
      isCorrected: false,
      overtimeStatus: overtimeStatusFor(dayType),
      overtimeReviewedBy: null,
      overtimeReviewedAt: null,
      overtimeNote: null,
    });
    try {
      await this.attendances.insert(record);
    } catch (err) {
      if (isDuplicateKey(err)) {
        throw appError('ALREADY_CHECKED_IN', 409, 'You have already checked in today');
      }
      throw err;
    }
    try {
      await this.photos.write(photoKey, bytes);
    } catch (err) {
      await this.attendances.delete({ id: record.id });
      throw err;
    }
    return toAttendanceDto(record, workDate);
  }

  async checkOut(actor: Actor, request: CheckRequest): Promise<AttendanceDto> {
    const bytes = Buffer.from(request.photoBase64 ?? '', 'base64');
    const photoKey = this.photos.keyFor(bytes);
    const location = locationOf(request);
    const now = this.clock();
    const workDate = wibDate(now);
    const record = await this.attendances.findOneBy({ employeeId: actor.employeeId, workDate });
    if (!record || record.checkOutAt) {
      throw appError('NO_OPEN_ATTENDANCE', 409, 'There is no open check-in for today');
    }
    const { locationRequired } = await this.directory.effectiveSchedule(actor, actor.employeeId);
    if (locationRequired && !location) {
      throw appError('LOCATION_REQUIRED', 422, 'Turn on location to check out');
    }
    const checkOut = {
      checkOutAt: now,
      checkOutPhoto: photoKey,
      checkOutLat: location?.lat ?? null,
      checkOutLng: location?.lng ?? null,
      checkOutAccuracyM: location?.accuracyM ?? null,
      isShortHours: isShortHours(
        wibMinuteOfDay(record.checkInAt),
        wibMinuteOfDay(now),
        record,
        record.dayType,
      ),
    };
    const { affected } = await this.attendances.update(
      { id: record.id, checkOutAt: IsNull() },
      checkOut,
    );
    if (!affected) throw appError('NO_OPEN_ATTENDANCE', 409, 'You have already checked out');
    try {
      await this.photos.write(photoKey, bytes);
    } catch (err) {
      await this.attendances.update(
        { id: record.id },
        {
          checkOutAt: null,
          checkOutPhoto: null,
          checkOutLat: null,
          checkOutLng: null,
          checkOutAccuracyM: null,
          isShortHours: null,
        },
      );
      throw err;
    }
    return toAttendanceDto(Object.assign(record, checkOut), workDate);
  }

  async history(actor: Actor, { from, to }: DateRange): Promise<AttendanceDto[]> {
    if (!DATE.test(from) || !DATE.test(to) || from > to) {
      throw appError('VALIDATION', 400, 'Choose a valid date range');
    }
    if (addDays(from, MAX_HISTORY_DAYS) < to) {
      throw appError('VALIDATION', 400, `The range can be at most ${MAX_HISTORY_DAYS} days`);
    }
    const rows = await this.attendances.find({
      where: { employeeId: actor.employeeId, workDate: Between(from, to) },
      order: { workDate: 'DESC' },
    });
    const today = wibDate(this.clock());
    return rows.map((row) => toAttendanceDto(row, today));
  }

  private async dayTypeOf(workDate: string): Promise<DayType> {
    return classifyDay(workDate, await this.holidays.holidayDates([workDate]));
  }
}
