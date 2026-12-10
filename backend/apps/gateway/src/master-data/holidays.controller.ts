import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsBoolean,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { P, type Actor, type HolidayDto } from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';

export class HolidayBody {
  @ApiProperty({ example: '2026-12-25' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  date: string;

  @ApiProperty({ example: 'Hari Raya Natal' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Repeat on this day and month every year; the year is ignored',
  })
  @IsOptional()
  @IsBoolean()
  annual?: boolean;
}

export class HolidayQuery {
  @ApiPropertyOptional({ example: 2026, description: 'Defaults to the current year' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}

@ApiTags('master data')
@ApiBearerAuth()
@Controller('holidays')
export class HolidaysController {
  constructor(private readonly rpc: RpcClient) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: HolidayQuery) {
    return this.rpc.send<HolidayDto[]>('attendance', P.HOLIDAYS_LIST, actor, query);
  }

  @AdminOnly()
  @Audit('holiday.create')
  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: HolidayBody) {
    return this.rpc.send<HolidayDto>('attendance', P.HOLIDAYS_CREATE, actor, body);
  }

  @AdminOnly()
  @Audit('holiday.update')
  @Patch(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: HolidayBody,
  ) {
    return this.rpc.send<HolidayDto>('attendance', P.HOLIDAYS_UPDATE, actor, { id, ...body });
  }

  @AdminOnly()
  @Audit('holiday.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    await this.rpc.send('attendance', P.HOLIDAYS_DELETE, actor, { id });
  }
}
