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
import { P, type Actor, type DepartmentDto } from '@remcheck/contracts';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';
import { DepartmentBody } from './master-data.dto.js';

@ApiTags('master data')
@ApiBearerAuth()
@AdminOnly()
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly rpc: RpcClient) {}

  @Get()
  list(@CurrentActor() actor: Actor) {
    return this.rpc.send<DepartmentDto[]>('employee', P.DEPARTMENTS_LIST, actor);
  }

  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: DepartmentBody) {
    return this.rpc.send<DepartmentDto>('employee', P.DEPARTMENTS_CREATE, actor, body);
  }

  @Patch(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DepartmentBody,
  ) {
    return this.rpc.send<DepartmentDto>('employee', P.DEPARTMENTS_UPDATE, actor, { id, ...body });
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    await this.rpc.send('employee', P.DEPARTMENTS_DELETE, actor, { id });
  }
}
