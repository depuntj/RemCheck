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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { P, type Actor, type EmployeeDto, type Page } from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { AdminOnly, CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';
import {
  CreateEmployeeBody,
  EmployeeListQueryDto,
  LeaveAllowanceBody,
  UpdateEmployeeBody,
} from './employee.dto.js';
import { OnboardingService } from './onboarding.service.js';

@ApiTags('employees')
@ApiBearerAuth()
@AdminOnly()
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly rpc: RpcClient,
    private readonly onboarding: OnboardingService,
  ) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: EmployeeListQueryDto) {
    return this.rpc.send<Page<EmployeeDto>>('employee', P.EMPLOYEES_LIST, actor, query);
  }

  @Get(':id')
  get(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.rpc.send<EmployeeDto>('employee', P.EMPLOYEES_GET, actor, { id });
  }

  @Audit('employee.create')
  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: CreateEmployeeBody) {
    return this.onboarding.create(actor, body);
  }

  @Audit('employee.update')
  @Patch(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateEmployeeBody,
  ) {
    return this.onboarding.update(actor, id, body);
  }

  @Audit('employee.setLeaveAllowance')
  @Patch(':id/leave-allowance')
  setLeaveAllowance(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { days }: LeaveAllowanceBody,
  ) {
    return this.rpc.send<EmployeeDto>('employee', P.EMPLOYEES_SET_LEAVE_ALLOWANCE, actor, {
      id,
      days,
    });
  }

  @Audit('employee.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    await this.onboarding.remove(actor, id);
  }
}
