import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, Matches } from 'class-validator';
import {
  AUDIT_ACTIONS,
  AUDIT_OUTCOMES,
  P,
  type Actor,
  type AuditAction,
  type AuditEntryDto,
  type AuditOutcome,
  type Page,
} from '@remcheck/contracts';
import { CurrentActor, Roles } from '../auth/decorators.js';
import { PageQueryDto } from '../http/query.dto.js';
import { RpcClient } from '../rpc/rpc-client.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class AuditListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01', description: 'WIB date, inclusive' })
  @IsOptional()
  @Matches(DATE, { message: 'from must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'WIB date, inclusive' })
  @IsOptional()
  @Matches(DATE, { message: 'to must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  to?: string;

  @ApiPropertyOptional({ enum: AUDIT_ACTIONS })
  @IsOptional()
  @IsIn(AUDIT_ACTIONS)
  action?: AuditAction;

  @ApiPropertyOptional({ enum: AUDIT_OUTCOMES })
  @IsOptional()
  @IsIn(AUDIT_OUTCOMES)
  outcome?: AuditOutcome;
}

/** Read only: entries are written by the gateway itself and are never changed or removed. */
@ApiTags('audit')
@ApiBearerAuth()
@Roles('IT_ADMIN')
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly rpc: RpcClient) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: AuditListQueryDto) {
    return this.rpc.send<Page<AuditEntryDto>>('auth', P.AUDIT_LIST, actor, query);
  }
}
