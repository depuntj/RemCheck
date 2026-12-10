import type { EmployeeSummary, Schedule } from './employee.js';
import type { LeaveOnDay } from './leave.js';

/**
 * Calendar dates are `YYYY-MM-DD` in WIB. An annual holiday falls on the same day and month
 * every year, so only the month and day of its `date` are kept.
 */
export interface HolidayInput {
  date: string;
  name: string;
  annual?: boolean;
}

export interface HolidayDto extends HolidayInput {
  id: string;
  /** For an annual holiday, its date in the year that was asked for. */
  date: string;
  annual: boolean;
}

export interface HolidayListQuery {
  year?: number;
}

export type DayType = 'WORKDAY' | 'WEEKEND' | 'HOLIDAY';

export type OvertimeStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Evidence {
  at: string;
  /** Null when a correction set this time: corrections never carry a photo. */
  photoUrl: string | null;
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
  overtimeReview: OvertimeReview | null;
}

export interface OvertimeReview {
  reviewedBy: string;
  reviewedAt: string;
  note: string | null;
}

export type OvertimeDecision = Exclude<OvertimeStatus, 'PENDING'>;

export interface OvertimeReviewRequest {
  attendanceId: string;
  decision: OvertimeDecision;
  note?: string;
}

export interface OvertimeListQuery {
  status?: OvertimeStatus;
  page?: number;
  pageSize?: number;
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
  /** Approved leave covering today; checking in is closed while it lasts. */
  leave: LeaveOnDay | null;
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

export const ATTENDANCE_FILTERS = ['late', 'short', 'missing', 'overtime', 'corrected'] as const;

export type AttendanceFilter = (typeof ATTENDANCE_FILTERS)[number];

export interface AttendanceListQuery extends DateRange {
  departmentId?: string;
  employeeId?: string;
  status?: AttendanceFilter;
  page?: number;
  pageSize?: number;
}

export interface AttendanceRow extends AttendanceDto {
  employee: EmployeeSummary;
}

export interface RevisionDto {
  id: string;
  correctionId: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  changedAt: string;
}

export interface AttendanceDetail extends AttendanceRow {
  revisions: RevisionDto[];
}

export type PhotoKind = 'in' | 'out';

export interface PhotoRef {
  id: string;
  kind: PhotoKind;
}

export interface PhotoPayload {
  base64: string;
  mime: string;
}

export type CorrectionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type ApprovalSide = 'HR' | 'IT';

export interface CorrectionRequest {
  attendanceId: string;
  reason: string;
  proposedCheckInAt?: string;
  proposedCheckOutAt?: string;
}

export interface CorrectionDto {
  id: string;
  attendanceId: string;
  workDate: string;
  employee: EmployeeSummary;
  requestedBy: string;
  reason: string;
  current: { checkInAt: string; checkOutAt: string | null };
  proposedCheckInAt: string | null;
  proposedCheckOutAt: string | null;
  status: CorrectionStatus;
  hrApprovedBy: string | null;
  hrApprovedAt: string | null;
  itApprovedBy: string | null;
  itApprovedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  rejectionNote: string | null;
  appliedAt: string | null;
  createdAt: string;
  /** Sides still missing an approval while the correction is pending. */
  awaiting: ApprovalSide[];
  /** Whether the caller can approve or reject it now. */
  canDecide: boolean;
}

export interface CorrectionListQuery {
  status?: CorrectionStatus;
}

export interface CorrectionDecision {
  id: string;
  note?: string;
}

export interface Dashboard {
  date: string;
  dayType: DayType;
  activeEmployees: number;
  present: number;
  late: number;
  notCheckedIn: EmployeeSummary[];
  /** On approved leave that day, so not counted as missing. */
  onLeave: EmployeeSummary[];
  overtimePending: number;
  correctionsPending: number;
  leavePending: number;
}
