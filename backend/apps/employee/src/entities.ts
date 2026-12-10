import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ANNUAL_LEAVE_DAYS } from '@remcheck/contracts';

abstract class Timestamped {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;
}

@Entity('departments')
export class Department extends Timestamped {
  @Column({ length: 100, unique: true })
  name: string;

  @Column({ length: 20, unique: true })
  code: string;
}

@Entity('positions')
@Index(['departmentId', 'name'], { unique: true })
export class Position extends Timestamped {
  @Column({ length: 100 })
  name: string;

  @Column({ name: 'department_id', length: 36 })
  departmentId: string;
}

@Entity('work_schedules')
export class WorkSchedule extends Timestamped {
  @Column({ length: 100, unique: true })
  name: string;

  @Column({ name: 'window_start', type: 'smallint' })
  windowStart: number;

  @Column({ name: 'window_end', type: 'smallint' })
  windowEnd: number;

  @Column({ name: 'min_work_minutes', type: 'smallint' })
  minWorkMinutes: number;

  @Column({ name: 'tolerance_minutes', type: 'smallint' })
  toleranceMinutes: number;

  @Column({ name: 'is_default', default: false })
  isDefault: boolean;
}

@Entity('employees')
export class Employee extends Timestamped {
  @Column({ name: 'employee_number', length: 20, unique: true })
  employeeNumber: string;

  @Column({ name: 'full_name', length: 150 })
  fullName: string;

  @Column({ length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Index()
  @Column({ name: 'department_id', length: 36 })
  departmentId: string;

  @Column({ name: 'position_id', length: 36 })
  positionId: string;

  @Index()
  @Column({ name: 'schedule_id', type: 'varchar', length: 36, nullable: true })
  scheduleId: string | null;

  @Column({ name: 'custom_window_start', type: 'smallint', nullable: true })
  customWindowStart: number | null;

  @Column({ name: 'custom_window_end', type: 'smallint', nullable: true })
  customWindowEnd: number | null;

  @Column({ name: 'custom_min_work_minutes', type: 'smallint', nullable: true })
  customMinWorkMinutes: number | null;

  @Column({ name: 'custom_tolerance_minutes', type: 'smallint', nullable: true })
  customToleranceMinutes: number | null;

  @Column({ name: 'location_required', default: true })
  locationRequired: boolean;

  @Column({ name: 'annual_leave_days', type: 'smallint', default: ANNUAL_LEAVE_DAYS })
  annualLeaveDays: number;

  @Column({ name: 'hire_date', type: 'date' })
  hireDate: string;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deletedAt: Date | null;
}
