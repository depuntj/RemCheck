import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  P,
  type DepartmentInput,
  type EmployeeIds,
  type EmployeeInput,
  type EmployeeListQuery,
  type EmployeeRef,
  type EmployeeUpdate,
  type LeaveAllowanceUpdate,
  type IdRef,
  type Msg,
  type PositionInput,
  type RosterQuery,
  type WorkScheduleInput,
} from '@remcheck/contracts';
import { EmployeesService } from './employees/employees.service.js';
import { MasterDataService } from './master-data/master-data.service.js';

const ok = { ok: true };

@Controller()
export class EmployeeController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly master: MasterDataService,
  ) {}

  @MessagePattern(P.DEPARTMENTS_LIST)
  listDepartments() {
    return this.master.listDepartments();
  }

  @MessagePattern(P.DEPARTMENTS_CREATE)
  createDepartment(@Payload() { actor, data }: Msg<DepartmentInput>) {
    return this.master.createDepartment(actor, data);
  }

  @MessagePattern(P.DEPARTMENTS_UPDATE)
  updateDepartment(@Payload() { actor, data }: Msg<IdRef & DepartmentInput>) {
    return this.master.updateDepartment(actor, data);
  }

  @MessagePattern(P.DEPARTMENTS_DELETE)
  async deleteDepartment(@Payload() { actor, data }: Msg<IdRef>) {
    await this.master.deleteDepartment(actor, data);
    return ok;
  }

  @MessagePattern(P.POSITIONS_LIST)
  listPositions() {
    return this.master.listPositions();
  }

  @MessagePattern(P.POSITIONS_CREATE)
  createPosition(@Payload() { actor, data }: Msg<PositionInput>) {
    return this.master.createPosition(actor, data);
  }

  @MessagePattern(P.POSITIONS_UPDATE)
  updatePosition(@Payload() { actor, data }: Msg<IdRef & PositionInput>) {
    return this.master.updatePosition(actor, data);
  }

  @MessagePattern(P.POSITIONS_DELETE)
  async deletePosition(@Payload() { actor, data }: Msg<IdRef>) {
    await this.master.deletePosition(actor, data);
    return ok;
  }

  @MessagePattern(P.SCHEDULES_LIST)
  listSchedules() {
    return this.master.listSchedules();
  }

  @MessagePattern(P.SCHEDULES_CREATE)
  createSchedule(@Payload() { actor, data }: Msg<WorkScheduleInput>) {
    return this.master.createSchedule(actor, data);
  }

  @MessagePattern(P.SCHEDULES_UPDATE)
  updateSchedule(@Payload() { actor, data }: Msg<IdRef & WorkScheduleInput>) {
    return this.master.updateSchedule(actor, data);
  }

  @MessagePattern(P.SCHEDULES_DELETE)
  async deleteSchedule(@Payload() { actor, data }: Msg<IdRef>) {
    await this.master.deleteSchedule(actor, data);
    return ok;
  }

  @MessagePattern(P.EMPLOYEES_LIST)
  list(@Payload() { actor, data }: Msg<EmployeeListQuery>) {
    return this.employees.list(actor, data);
  }

  @MessagePattern(P.EMPLOYEES_GET)
  get(@Payload() { actor, data }: Msg<IdRef>) {
    return this.employees.get(actor, data);
  }

  @MessagePattern(P.EMPLOYEES_CREATE)
  create(@Payload() { actor, data }: Msg<EmployeeInput>) {
    return this.employees.create(actor, data);
  }

  @MessagePattern(P.EMPLOYEES_UPDATE)
  update(@Payload() { actor, data }: Msg<EmployeeUpdate>) {
    return this.employees.update(actor, data);
  }

  @MessagePattern(P.EMPLOYEES_DELETE)
  async remove(@Payload() { actor, data }: Msg<IdRef>) {
    await this.employees.remove(actor, data);
    return ok;
  }

  @MessagePattern(P.EMPLOYEES_PURGE)
  async purge(@Payload() { actor, data }: Msg<IdRef>) {
    await this.employees.purge(actor, data);
    return ok;
  }

  @MessagePattern(P.EMPLOYEES_GET_MANY)
  getMany(@Payload() { data }: Msg<EmployeeIds>) {
    return this.employees.getMany(data);
  }

  @MessagePattern(P.EMPLOYEES_ACTIVE_IDS)
  activeIds(@Payload() { data }: Msg<{ departmentId?: string }>) {
    return this.employees.activeIds(data?.departmentId);
  }

  @MessagePattern(P.EMPLOYEES_ROSTER)
  roster(@Payload() { data }: Msg<RosterQuery>) {
    return this.employees.roster(data);
  }

  @MessagePattern(P.EMPLOYEES_SET_LEAVE_ALLOWANCE)
  setLeaveAllowance(@Payload() { actor, data }: Msg<LeaveAllowanceUpdate>) {
    return this.employees.setLeaveAllowance(actor, data);
  }

  @MessagePattern(P.EMPLOYEES_LEAVE_ALLOWANCE)
  leaveAllowance(@Payload() { data }: Msg<EmployeeRef>) {
    return this.employees.leaveAllowance(data);
  }

  @MessagePattern(P.EMPLOYEES_EFFECTIVE_SCHEDULE)
  effectiveSchedule(@Payload() { data }: Msg<EmployeeRef>) {
    return this.employees.effectiveSchedule(data.employeeId);
  }
}
