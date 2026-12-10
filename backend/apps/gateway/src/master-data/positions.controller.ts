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
import { P, type Actor, type PositionDto } from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';
import { PositionBody } from './master-data.dto.js';

@ApiTags('master data')
@ApiBearerAuth()
@AdminOnly()
@Controller('positions')
export class PositionsController {
  constructor(private readonly rpc: RpcClient) {}

  @Get()
  list(@CurrentActor() actor: Actor) {
    return this.rpc.send<PositionDto[]>('employee', P.POSITIONS_LIST, actor);
  }

  @Audit('position.create')
  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: PositionBody) {
    return this.rpc.send<PositionDto>('employee', P.POSITIONS_CREATE, actor, body);
  }

  @Audit('position.update')
  @Patch(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PositionBody,
  ) {
    return this.rpc.send<PositionDto>('employee', P.POSITIONS_UPDATE, actor, { id, ...body });
  }

  @Audit('position.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    await this.rpc.send('employee', P.POSITIONS_DELETE, actor, { id });
  }
}
