import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  ANNUAL_LEAVE_DAYS,
  MAX_ANNUAL_LEAVE_DAYS,
  ROLES,
  type Role,
  type ScheduleMode,
} from '@remcheck/contracts';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../auth/auth.dto.js';
import { PageQueryDto } from '../http/query.dto.js';
import { ScheduleBody } from '../master-data/master-data.dto.js';

export class EmployeeBody {
  @ApiProperty({ example: 'EMP-001' })
  @Matches(/^[A-Za-z0-9-]{1,20}$/, {
    message: 'employeeNumber must be 1-20 letters, digits or dashes',
  })
  employeeNumber: string;

  @ApiProperty({ example: 'Sari Wulandari' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @ApiProperty({ example: 'sari@remcheck.test' })
  @IsEmail()
  @MaxLength(160)
  email: string;

  @ApiPropertyOptional({ example: '+6281234567890' })
  @IsOptional()
  @Matches(/^\+?[0-9 -]{6,20}$/, { message: 'phone must be digits, spaces or dashes' })
  phone?: string | null;

  @ApiProperty()
  @IsUUID()
  departmentId: string;

  @ApiProperty()
  @IsUUID()
  positionId: string;

  @ApiPropertyOptional({ enum: ['NAMED', 'CUSTOM'], default: 'NAMED' })
  @IsOptional()
  @IsIn(['NAMED', 'CUSTOM'])
  scheduleMode?: ScheduleMode;

  @ApiPropertyOptional({ description: 'Omit to use the default schedule' })
  @IsOptional()
  @IsUUID()
  scheduleId?: string | null;

  @ApiPropertyOptional({ type: ScheduleBody })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScheduleBody)
  customSchedule?: ScheduleBody | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  locationRequired?: boolean;

  @ApiPropertyOptional({ default: ANNUAL_LEAVE_DAYS, maximum: MAX_ANNUAL_LEAVE_DAYS })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_ANNUAL_LEAVE_DAYS)
  annualLeaveDays?: number;

  @ApiProperty({ example: '2026-01-05' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hireDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  hireDate: string;
}

export class CreateEmployeeBody extends EmployeeBody {
  @ApiProperty({
    minLength: MIN_PASSWORD_LENGTH,
    description: 'Initial password; changed on first sign-in',
  })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;

  @ApiPropertyOptional({ enum: ROLES, default: 'EMPLOYEE' })
  @IsOptional()
  @IsIn(ROLES)
  role?: Role;
}

export class UpdateEmployeeBody extends PartialType(EmployeeBody) {}

export class EmployeeListQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;
}

export class LeaveAllowanceBody {
  @ApiProperty({ minimum: 0, maximum: MAX_ANNUAL_LEAVE_DAYS, example: 12 })
  @IsInt()
  @Min(0)
  @Max(MAX_ANNUAL_LEAVE_DAYS)
  days: number;
}
