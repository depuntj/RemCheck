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
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { P, type Actor, type WorkScheduleDto } from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';
import { WorkScheduleBody } from './master-data.dto.js';

@ApiTags('master data')
@ApiBearerAuth()
@AdminOnly()
@Controller('work-schedules')
export class SchedulesController {
  constructor(private readonly rpc: RpcClient) {}

  @Get()
  list(@CurrentActor() actor: Actor) {
    return this.rpc.send<WorkScheduleDto[]>('employee', P.SCHEDULES_LIST, actor);
  }

  @Audit('schedule.create')
  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: WorkScheduleBody) {
    return this.rpc.send<WorkScheduleDto>('employee', P.SCHEDULES_CREATE, actor, body);
  }

  @Audit('schedule.update')
  @Patch(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: WorkScheduleBody,
  ) {
    return this.rpc.send<WorkScheduleDto>('employee', P.SCHEDULES_UPDATE, actor, { id, ...body });
  }

  @Audit('schedule.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    await this.rpc.send('employee', P.SCHEDULES_DELETE, actor, { id });
  }
}
