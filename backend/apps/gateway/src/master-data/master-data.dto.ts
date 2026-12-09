import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const MINUTES_IN_DAY = 1439;

export class DepartmentBody {
  @ApiProperty({ example: 'Finance' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'FIN' })
  @Matches(/^[A-Za-z0-9-]{2,20}$/, { message: 'code must be 2-20 letters, digits or dashes' })
  code: string;
}

export class PositionBody {
  @ApiProperty({ example: 'Accountant' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty()
  @IsUUID()
  departmentId: string;
}

export class ScheduleBody {
  @ApiProperty({ description: 'Minutes after midnight, WIB', example: 420 })
  @IsInt()
  @Min(0)
  @Max(MINUTES_IN_DAY)
  windowStart: number;

  @ApiProperty({ description: 'Minutes after midnight, WIB', example: 1080 })
  @IsInt()
  @Min(0)
  @Max(MINUTES_IN_DAY)
  windowEnd: number;

  @ApiProperty({ example: 480 })
  @IsInt()
  @Min(1)
  @Max(MINUTES_IN_DAY)
  minWorkMinutes: number;

  @ApiProperty({ example: 15 })
  @IsInt()
  @Min(0)
  @Max(120)
  toleranceMinutes: number;
}

export class WorkScheduleBody extends ScheduleBody {
  @ApiProperty({ example: 'Kantor 07-18' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
