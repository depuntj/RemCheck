import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { CorrectionStatus } from './corrections/correction-approval.js';
import type { DayType, LeaveStatus, LeaveType, OvertimeStatus } from '@remcheck/contracts';

abstract class Timestamped {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;
}

const decimal = { type: 'decimal', precision: 9, scale: 6, nullable: true } as const;

@Entity('holidays')
export class Holiday extends Timestamped {
  @Column({ type: 'date', unique: true })
  date: string;

  @Column({ length: 100 })
  name: string;

  @Column({ name: 'is_annual', default: false })
  annual: boolean;
}

@Entity('attendances')
@Index(['employeeId', 'workDate'], { unique: true })
export class Attendance extends Timestamped {
  @Column({ name: 'employee_id', length: 36 })
  employeeId: string;

  @Column({ name: 'work_date', type: 'date' })
  workDate: string;

  @Column({ name: 'check_in_at', type: 'timestamp' })
  checkInAt: Date;

  @Column({ name: 'check_in_photo', length: 120 })
  checkInPhoto: string;

  @Column({ name: 'check_in_lat', ...decimal })
  checkInLat: string | null;

  @Column({ name: 'check_in_lng', ...decimal })
  checkInLng: string | null;

  @Column({ name: 'check_in_accuracy_m', type: 'int', nullable: true })
  checkInAccuracyM: number | null;

  @Column({ name: 'check_out_at', type: 'timestamp', nullable: true })
  checkOutAt: Date | null;

  @Column({ name: 'check_out_photo', type: 'varchar', length: 120, nullable: true })
  checkOutPhoto: string | null;

  @Column({ name: 'check_out_lat', ...decimal })
  checkOutLat: string | null;

  @Column({ name: 'check_out_lng', ...decimal })
  checkOutLng: string | null;

  @Column({ name: 'check_out_accuracy_m', type: 'int', nullable: true })
  checkOutAccuracyM: number | null;

  @Column({ name: 'day_type', type: 'varchar', length: 10 })
  dayType: DayType;

  @Column({ name: 'window_start', type: 'smallint' })
  windowStart: number;

  @Column({ name: 'window_end', type: 'smallint' })
  windowEnd: number;

  @Column({ name: 'min_work_minutes', type: 'smallint' })
  minWorkMinutes: number;

  @Column({ name: 'tolerance_minutes', type: 'smallint' })
  toleranceMinutes: number;

  @Column({ name: 'is_late', default: false })
  isLate: boolean;

  @Column({ name: 'is_short_hours', type: 'boolean', nullable: true })
  isShortHours: boolean | null;

  @Column({ name: 'is_corrected', default: false })
  isCorrected: boolean;

  @Column({ name: 'overtime_status', type: 'varchar', length: 10, nullable: true })
  overtimeStatus: OvertimeStatus | null;

  @Column({ name: 'overtime_reviewed_by', type: 'varchar', length: 36, nullable: true })
  overtimeReviewedBy: string | null;

  @Column({ name: 'overtime_reviewed_at', type: 'timestamp', nullable: true })
  overtimeReviewedAt: Date | null;

  @Column({ name: 'overtime_note', type: 'varchar', length: 500, nullable: true })
  overtimeNote: string | null;
}

@Entity('corrections')
export class Correction extends Timestamped {
  @Index()
  @Column({ name: 'attendance_id', length: 36 })
  attendanceId: string;

  @Column({ name: 'requested_by', length: 36 })
  requestedBy: string;

  @Column({ length: 500 })
  reason: string;

  @Column({ name: 'proposed_check_in_at', type: 'timestamp', nullable: true })
  proposedCheckInAt: Date | null;

  @Column({ name: 'proposed_check_out_at', type: 'timestamp', nullable: true })
  proposedCheckOutAt: Date | null;

  @Column({ type: 'varchar', length: 10 })
  status: CorrectionStatus;

  @Column({ name: 'hr_approved_by', type: 'varchar', length: 36, nullable: true })
  hrApprovedBy: string | null;

  @Column({ name: 'hr_approved_at', type: 'timestamp', nullable: true })
  hrApprovedAt: Date | null;

  @Column({ name: 'it_approved_by', type: 'varchar', length: 36, nullable: true })
  itApprovedBy: string | null;

  @Column({ name: 'it_approved_at', type: 'timestamp', nullable: true })
  itApprovedAt: Date | null;

  @Column({ name: 'rejected_by', type: 'varchar', length: 36, nullable: true })
  rejectedBy: string | null;

  @Column({ name: 'rejected_at', type: 'timestamp', nullable: true })
  rejectedAt: Date | null;

  @Column({ name: 'rejection_note', type: 'varchar', length: 500, nullable: true })
  rejectionNote: string | null;

  @Column({ name: 'applied_at', type: 'timestamp', nullable: true })
  appliedAt: Date | null;
}

@Entity('attendance_revisions')
export class AttendanceRevision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'attendance_id', length: 36 })
  attendanceId: string;

  @Column({ name: 'correction_id', length: 36 })
  correctionId: string;

  @Column({ length: 40 })
  field: string;

  @Column({ name: 'old_value', type: 'varchar', length: 40, nullable: true })
  oldValue: string | null;

  @Column({ name: 'new_value', type: 'varchar', length: 40, nullable: true })
  newValue: string | null;

  @CreateDateColumn({ name: 'changed_at', type: 'timestamp' })
  changedAt: Date;
}

@Entity('leave_requests')
@Index(['employeeId', 'startDate'])
@Index(['status'])
export class LeaveRequest extends Timestamped {
  @Column({ name: 'employee_id', length: 36 })
  employeeId: string;

  @Column({ type: 'varchar', length: 10 })
  type: LeaveType;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  /** Working days in the range when it was requested; a holiday added later does not refund it. */
  @Column({ type: 'smallint' })
  days: number;

  @Column({ length: 500 })
  reason: string;

  @Column({ type: 'varchar', length: 10 })
  status: LeaveStatus;

  @Column({ name: 'decided_by', type: 'varchar', length: 36, nullable: true })
  decidedBy: string | null;

  @Column({ name: 'decided_at', type: 'timestamp', nullable: true })
  decidedAt: Date | null;

  @Column({ name: 'decision_note', type: 'varchar', length: 500, nullable: true })
  decisionNote: string | null;
}

export const ENTITIES = [Holiday, Attendance, Correction, AttendanceRevision, LeaveRequest];
