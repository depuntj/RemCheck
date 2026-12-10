import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  P,
  type Actor,
  type AttendanceRow,
  type OvertimeDecision,
  type OvertimeStatus,
  type Page,
} from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { PageQueryDto } from '../http/query.dto.js';
import { RpcClient } from '../rpc/rpc-client.js';

const DECISIONS: OvertimeDecision[] = ['APPROVED', 'REJECTED'];
const STATUSES: OvertimeStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

export class OvertimeQuery extends PageQueryDto {
  @ApiPropertyOptional({ enum: STATUSES })
  @IsOptional()
  @IsIn(STATUSES)
  status?: OvertimeStatus;
}

export class OvertimeReviewBody {
  @ApiProperty({ enum: DECISIONS })
  @IsIn(DECISIONS)
  decision: OvertimeDecision;

  @ApiPropertyOptional({ example: 'Lembur untuk tutup buku akhir bulan' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

@ApiTags('overtime')
@ApiBearerAuth()
@AdminOnly()
@Controller('overtime')
export class OvertimeController {
  constructor(private readonly rpc: RpcClient) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: OvertimeQuery) {
    return this.rpc.send<Page<AttendanceRow>>('attendance', P.OVERTIME_LIST, actor, query);
  }

  @Audit('overtime.review')
  @Post(':attendanceId/review')
  review(
    @CurrentActor() actor: Actor,
    @Param('attendanceId', ParseUUIDPipe) attendanceId: string,
    @Body() body: OvertimeReviewBody,
  ) {
    return this.rpc.send<AttendanceRow>('attendance', P.OVERTIME_REVIEW, actor, {
      attendanceId,
      ...body,
    });
  }
}
