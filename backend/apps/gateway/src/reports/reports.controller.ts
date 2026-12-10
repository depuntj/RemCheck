import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiProduces,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Min } from 'class-validator';
import { P, type Actor, type YearlyReport } from '@remcheck/contracts';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';

export class YearlyReportQueryDto {
  @ApiProperty({ example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  year: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;
}

@ApiTags('reports')
@ApiBearerAuth()
@AdminOnly()
@Controller('reports')
export class ReportsController {
  constructor(private readonly rpc: RpcClient) {}

  @Get('yearly')
  yearly(@CurrentActor() actor: Actor, @Query() query: YearlyReportQueryDto) {
    return this.rpc.send<YearlyReport>('attendance', P.REPORT_YEARLY, actor, query);
  }

  @Get('yearly.csv')
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async yearlyCsv(@CurrentActor() actor: Actor, @Query() query: YearlyReportQueryDto) {
    const { csv } = await this.rpc.send<{ csv: string }>(
      'attendance',
      P.REPORT_YEARLY_EXPORT,
      actor,
      query,
    );
    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      disposition: `attachment; filename="laporan_tahunan_${query.year}.csv"`,
    });
  }
}
