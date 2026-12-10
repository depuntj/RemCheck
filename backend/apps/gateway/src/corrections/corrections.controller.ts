import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { P, type Actor, type CorrectionDto, type CorrectionStatus } from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';

const STATUSES: CorrectionStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

export class CorrectionBody {
  @ApiProperty()
  @IsUUID()
  attendanceId: string;

  @ApiProperty({ example: 'Lupa absen pulang karena listrik padam' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;

  @ApiPropertyOptional({ example: '2026-12-08T08:00:00+07:00' })
  @IsOptional()
  @IsISO8601({ strict: true })
  proposedCheckInAt?: string;

  @ApiPropertyOptional({ example: '2026-12-08T17:00:00+07:00' })
  @IsOptional()
  @IsISO8601({ strict: true })
  proposedCheckOutAt?: string;
}

export class RejectBody {
  @ApiProperty({ example: 'Tidak ada bukti pendukung' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  note: string;
}

export class InboxQuery {
  @ApiPropertyOptional({ enum: STATUSES, default: 'PENDING' })
  @IsOptional()
  @IsIn(STATUSES)
  status?: CorrectionStatus;
}

@ApiTags('corrections')
@ApiBearerAuth()
@Controller('corrections')
export class CorrectionsController {
  constructor(private readonly rpc: RpcClient) {}

  @Audit('correction.create')
  @Post()
  request(@CurrentActor() actor: Actor, @Body() body: CorrectionBody) {
    return this.rpc.send<CorrectionDto>('attendance', P.CORRECTIONS_CREATE, actor, body);
  }

  @Get('mine')
  mine(@CurrentActor() actor: Actor) {
    return this.rpc.send<CorrectionDto[]>('attendance', P.CORRECTIONS_MINE, actor);
  }

  @Get('pending-count')
  pendingCount(@CurrentActor() actor: Actor) {
    return this.rpc.send<{ count: number }>('attendance', P.CORRECTIONS_PENDING_COUNT, actor);
  }

  @AdminOnly()
  @Get()
  inbox(@CurrentActor() actor: Actor, @Query() query: InboxQuery) {
    return this.rpc.send<CorrectionDto[]>('attendance', P.CORRECTIONS_INBOX, actor, query);
  }

  @AdminOnly()
  @Audit('correction.approve')
  @Post(':id/approve')
  @HttpCode(200)
  approve(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.rpc.send<CorrectionDto>('attendance', P.CORRECTIONS_APPROVE, actor, { id });
  }

  @AdminOnly()
  @Audit('correction.reject')
  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { note }: RejectBody,
  ) {
    return this.rpc.send<CorrectionDto>('attendance', P.CORRECTIONS_REJECT, actor, { id, note });
  }
}
