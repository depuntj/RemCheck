import type { Schedule } from './employee.js';

/** Calendar dates are `YYYY-MM-DD` in WIB. */
export interface HolidayInput {
  date: string;
  name: string;
}

export interface HolidayDto extends HolidayInput {
  id: string;
}

export interface HolidayListQuery {
  year?: number;
}

export type DayType = 'WORKDAY' | 'WEEKEND' | 'HOLIDAY';

export type OvertimeStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Evidence {
  at: string;
  photoUrl: string;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
}

export interface AttendanceStatus {
  late: boolean;
  shortHours: boolean | null;
  missingCheckout: boolean;
  corrected: boolean;
  overtime: OvertimeStatus | null;
}

export interface AttendanceDto {
  id: string;
  employeeId: string;
  workDate: string;
  dayType: DayType;
  schedule: Schedule;
  checkIn: Evidence;
  checkOut: Evidence | null;
  workedMinutes: number | null;
  hasLocation: { checkIn: boolean; checkOut: boolean };
  status: AttendanceStatus;
}

export type TodayState = 'NOT_STARTED' | 'CHECKED_IN' | 'DONE';

export interface TodayView {
  workDate: string;
  dayType: DayType;
  schedule: Schedule;
  scheduleName: string | null;
  locationRequired: boolean;
  record: AttendanceDto | null;
  state: TodayState;
}

export interface CheckRequest {
  photoBase64: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
}

export interface DateRange {
  from: string;
  to: string;
}
