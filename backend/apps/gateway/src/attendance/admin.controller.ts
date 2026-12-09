import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiProduces,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import {
  ATTENDANCE_FILTERS,
  P,
  type Actor,
  type AttendanceFilter,
  type AttendanceRow,
  type Dashboard,
  type Page,
} from '@remcheck/contracts';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class AttendanceFilterQuery {
  @ApiProperty({ example: '2026-12-01' })
  @Matches(ISO_DATE, { message: 'from must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  from: string;

  @ApiProperty({ example: '2026-12-31' })
  @Matches(ISO_DATE, { message: 'to must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  to: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiPropertyOptional({ enum: ATTENDANCE_FILTERS })
  @IsOptional()
  @IsIn(ATTENDANCE_FILTERS)
  status?: AttendanceFilter;
}

export class AttendancePageQuery extends AttendanceFilterQuery {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class DashboardQuery {
  @ApiPropertyOptional({ example: '2026-12-09', description: 'Defaults to today (WIB)' })
  @IsOptional()
  @Matches(ISO_DATE, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  date?: string;
}

@ApiTags('attendance (admin)')
@ApiBearerAuth()
@AdminOnly()
@Controller('attendance')
export class AdminAttendanceController {
  constructor(private readonly rpc: RpcClient) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: AttendancePageQuery) {
    return this.rpc.send<Page<AttendanceRow>>('attendance', P.ATTENDANCE_LIST, actor, query);
  }

  @Get('dashboard')
  dashboard(@CurrentActor() actor: Actor, @Query() query: DashboardQuery) {
    return this.rpc.send<Dashboard>('attendance', P.ATTENDANCE_DASHBOARD, actor, query);
  }

  @Get('export.csv')
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(@CurrentActor() actor: Actor, @Query() query: AttendanceFilterQuery) {
    const { csv } = await this.rpc.send<{ csv: string }>(
      'attendance',
      P.ATTENDANCE_EXPORT,
      actor,
      query,
    );
    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      disposition: `attachment; filename="absensi_${query.from}_${query.to}.csv"`,
    });
  }
}
