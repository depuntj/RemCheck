import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  LEAVE_TYPES,
  P,
  type Actor,
  type LeaveDto,
  type LeaveStatus,
  type LeaveType,
  type MyLeave,
} from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { AdminOnly, CurrentActor, Roles } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';

const STATUSES: LeaveStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class LeaveBody {
  @ApiProperty({ enum: LEAVE_TYPES, example: 'ANNUAL' })
  @IsIn(LEAVE_TYPES)
  type: LeaveType;

  @ApiProperty({ example: '2026-12-21' })
  @Matches(DATE, { message: 'startDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  startDate: string;

  @ApiProperty({ example: '2026-12-23' })
  @Matches(DATE, { message: 'endDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  endDate: string;

  @ApiProperty({ example: 'Pulang kampung untuk acara keluarga' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}

export class ApproveLeaveBody {
  @ApiPropertyOptional({ example: 'Selamat berlibur' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectLeaveBody {
  @ApiProperty({ example: 'Bertepatan dengan tutup buku akhir tahun' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  note: string;
}

export class LeaveQuery {
  @ApiPropertyOptional({ enum: STATUSES, default: 'PENDING' })
  @IsOptional()
  @IsIn(STATUSES)
  status?: LeaveStatus;
}

@ApiTags('leave')
@ApiBearerAuth()
@Controller('leave')
export class LeaveController {
  constructor(private readonly rpc: RpcClient) {}

  @Audit('leave.create')
  @Post()
  request(@CurrentActor() actor: Actor, @Body() body: LeaveBody) {
    return this.rpc.send<LeaveDto>('attendance', P.LEAVE_REQUEST, actor, body);
  }

  @Get('mine')
  mine(@CurrentActor() actor: Actor) {
    return this.rpc.send<MyLeave>('attendance', P.LEAVE_MINE, actor);
  }

  @Get('pending-count')
  pendingCount(@CurrentActor() actor: Actor) {
    return this.rpc.send<{ count: number }>('attendance', P.LEAVE_PENDING_COUNT, actor);
  }

  @Audit('leave.cancel')
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.rpc.send<LeaveDto>('attendance', P.LEAVE_CANCEL, actor, { id });
  }

  @AdminOnly()
  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: LeaveQuery) {
    return this.rpc.send<LeaveDto[]>('attendance', P.LEAVE_LIST, actor, query);
  }

  @Roles('HR_ADMIN')
  @Audit('leave.approve')
  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { note }: ApproveLeaveBody,
  ) {
    return this.rpc.send<LeaveDto>('attendance', P.LEAVE_APPROVE, actor, { id, note });
  }

  @Roles('HR_ADMIN')
  @Audit('leave.reject')
  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { note }: RejectLeaveBody,
  ) {
    return this.rpc.send<LeaveDto>('attendance', P.LEAVE_REJECT, actor, { id, note });
  }
}
