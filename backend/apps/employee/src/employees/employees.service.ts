import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  IsNull,
  LessThanOrEqual,
  Like,
  MoreThanOrEqual,
  Repository,
  type FindOptionsWhere,
} from 'typeorm';
import {
  ANNUAL_LEAVE_DAYS,
  appError,
  assertAdmin,
  MAX_ANNUAL_LEAVE_DAYS,
  type Actor,
  type EffectiveSchedule,
  type EmployeeDto,
  type EmployeeIds,
  type LeaveAllowanceUpdate,
  type EmployeeInput,
  type EmployeeListQuery,
  type EmployeeRef,
  type EmployeeSummary,
  type EmployeeUpdate,
  type IdRef,
  type Page,
  type RosterEntry,
  type RosterQuery,
} from '@remcheck/contracts';
import { containing, isDuplicateKey, wibDate, wibToUtc } from '@remcheck/common';
import { Department, Employee, Position, WorkSchedule } from '../entities.js';
import { customScheduleOf, resolveSchedule, validateSchedule } from './effective-schedule.js';

const MAX_PAGE_SIZE = 100;

interface Lookups {
  departments: Map<string, Department>;
  positions: Map<string, Position>;
  schedules: Map<string, WorkSchedule>;
}

function assertLeaveDays(days: number): void {
  if (!Number.isInteger(days) || days < 0 || days > MAX_ANNUAL_LEAVE_DAYS) {
    throw appError(
      'VALIDATION',
      400,
      `Annual leave must be a whole number of days from 0 to ${MAX_ANNUAL_LEAVE_DAYS}`,
    );
  }
}

@Injectable()
export class EmployeesService {
  constructor(
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(Position) private readonly positions: Repository<Position>,
    @InjectRepository(WorkSchedule) private readonly schedules: Repository<WorkSchedule>,
  ) {}

  async list(actor: Actor, query: EmployeeListQuery): Promise<Page<EmployeeDto>> {
    assertAdmin(actor, 'view employees');
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? 20));
    const base: FindOptionsWhere<Employee> = query.departmentId
      ? { departmentId: query.departmentId }
      : {};
    const search = query.search?.trim();
    const where = search
      ? [
          { ...base, fullName: Like(containing(search)) },
          { ...base, employeeNumber: Like(containing(search)) },
          { ...base, email: Like(containing(search.toLowerCase())) },
        ]
      : base;
    const [rows, total] = await this.employees.findAndCount({
      where,
      order: { fullName: 'ASC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    const lookups = await this.lookups(rows);
    return { items: rows.map((e) => this.toDto(e, lookups)), total, page, pageSize };
  }

  async get(actor: Actor, { id }: IdRef): Promise<EmployeeDto> {
    if (actor.employeeId !== id) assertAdmin(actor, 'view other employees');
    const employee = await this.employees.findOneBy({ id });
    if (!employee) throw appError('NOT_FOUND', 404, 'Employee not found');
    return this.toDto(employee, await this.lookups([employee]));
  }

  async create(actor: Actor, input: EmployeeInput): Promise<EmployeeDto> {
    assertAdmin(actor, 'add employees');
    const employee = this.employees.create({
      locationRequired: true,
      annualLeaveDays: ANNUAL_LEAVE_DAYS,
      phone: null,
    });
    return this.save(employee, input);
  }

  async update(actor: Actor, { id, ...changes }: EmployeeUpdate): Promise<EmployeeDto> {
    assertAdmin(actor, 'edit employees');
    const employee = await this.employees.findOneBy({ id });
    if (!employee) throw appError('NOT_FOUND', 404, 'Employee not found');
    const current: EmployeeInput = {
      employeeNumber: employee.employeeNumber,
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone,
      departmentId: employee.departmentId,
      positionId: employee.positionId,
      scheduleMode: employee.scheduleId ? 'NAMED' : 'CUSTOM',
      scheduleId: employee.scheduleId,
      customSchedule: customScheduleOf(employee),
      locationRequired: employee.locationRequired,
      annualLeaveDays: employee.annualLeaveDays,
      hireDate: employee.hireDate,
    };
    return this.save(employee, { ...current, ...changes });
  }

  async remove(actor: Actor, { id }: IdRef): Promise<void> {
    assertAdmin(actor, 'remove employees');
    const { affected } = await this.employees.softDelete({ id });
    if (!affected) throw appError('NOT_FOUND', 404, 'Employee not found');
  }

  /** Hard delete, only for undoing an onboarding whose login could not be created. */
  async purge(actor: Actor, { id }: IdRef): Promise<void> {
    assertAdmin(actor, 'remove employees');
    await this.employees.delete({ id });
  }

  async getMany({ ids }: EmployeeIds): Promise<EmployeeSummary[]> {
    if (ids.length === 0) return [];
    const rows = await this.employees.find({ where: { id: In(ids) }, withDeleted: true });
    return this.summarize(rows);
  }

  /** Everyone employed for at least a day of the range, including those since removed. */
  async roster({ from, to, departmentId, employeeId }: RosterQuery): Promise<RosterEntry[]> {
    const scope = {
      hireDate: LessThanOrEqual(to),
      ...(departmentId ? { departmentId } : {}),
      ...(employeeId ? { id: employeeId } : {}),
    };
    const rows = await this.employees.find({
      where: [
        { ...scope, deletedAt: IsNull() },
        { ...scope, deletedAt: MoreThanOrEqual(wibToUtc(from, 0)) },
      ],
      withDeleted: true,
    });
    const summaries = await this.summarize(rows);
    return rows.map((e, i) => ({
      ...summaries[i],
      hireDate: e.hireDate,
      leftOn: e.deletedAt ? wibDate(e.deletedAt) : null,
    }));
  }

  async setLeaveAllowance(actor: Actor, { id, days }: LeaveAllowanceUpdate): Promise<EmployeeDto> {
    assertAdmin(actor, 'set leave allowances');
    assertLeaveDays(days);
    const { affected } = await this.employees.update({ id }, { annualLeaveDays: days });
    if (!affected) throw appError('NOT_FOUND', 404, 'Employee not found');
    return this.get(actor, { id });
  }

  async leaveAllowance({ employeeId }: EmployeeRef): Promise<{ days: number }> {
    const employee = await this.employees.findOne({
      select: { id: true, annualLeaveDays: true },
      where: { id: employeeId },
      withDeleted: true,
    });
    if (!employee) throw appError('NOT_FOUND', 404, 'Employee not found');
    return { days: employee.annualLeaveDays };
  }

  private async summarize(rows: Employee[]): Promise<EmployeeSummary[]> {
    const lookups = await this.lookups(rows);
    return rows.map((e) => ({
      id: e.id,
      employeeNumber: e.employeeNumber,
      fullName: e.fullName,
      departmentId: e.departmentId,
      departmentName: lookups.departments.get(e.departmentId)?.name ?? '',
      positionName: lookups.positions.get(e.positionId)?.name ?? '',
      isDeleted: e.deletedAt !== null,
    }));
  }

  async activeIds(departmentId?: string): Promise<string[]> {
    const rows = await this.employees.find({
      select: { id: true },
      where: departmentId ? { departmentId } : {},
    });
    return rows.map((e) => e.id);
  }

  async effectiveSchedule(employeeId: string): Promise<EffectiveSchedule> {
    const employee = await this.employees.findOne({ where: { id: employeeId }, withDeleted: true });
    if (!employee) throw appError('NOT_FOUND', 404, 'Employee not found');
    const named = employee.scheduleId
      ? await this.schedules.findOneBy({ id: employee.scheduleId })
      : null;
    return { ...resolveSchedule(employee, named), locationRequired: employee.locationRequired };
  }

  private async save(employee: Employee, input: EmployeeInput): Promise<EmployeeDto> {
    const [department, position] = await Promise.all([
      this.departments.findOneBy({ id: input.departmentId }),
      this.positions.findOneBy({ id: input.positionId }),
    ]);
    if (!department) throw appError('VALIDATION', 400, 'Unknown department');
    const leaveDays = input.annualLeaveDays ?? employee.annualLeaveDays;
    assertLeaveDays(leaveDays);
    if (!position || position.departmentId !== department.id) {
      throw appError('VALIDATION', 400, 'The position does not belong to this department');
    }
    Object.assign(employee, {
      employeeNumber: input.employeeNumber.trim(),
      fullName: input.fullName.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone?.trim() || null,
      departmentId: department.id,
      positionId: position.id,
      locationRequired: input.locationRequired ?? employee.locationRequired,
      annualLeaveDays: leaveDays,
      hireDate: input.hireDate,
    });
    await this.applySchedule(employee, input);
    try {
      const saved = await this.employees.save(employee);
      return this.toDto(saved, await this.lookups([saved]));
    } catch (err) {
      if (isDuplicateKey(err)) {
        throw appError('CONFLICT', 409, 'Employee number or email is already used');
      }
      throw err;
    }
  }

  private async applySchedule(employee: Employee, input: EmployeeInput): Promise<void> {
    const clearCustom = {
      customWindowStart: null,
      customWindowEnd: null,
      customMinWorkMinutes: null,
      customToleranceMinutes: null,
    };
    if (input.scheduleMode === 'CUSTOM') {
      if (!input.customSchedule) throw appError('VALIDATION', 400, 'Custom schedule is required');
      validateSchedule(input.customSchedule);
      const { windowStart, windowEnd, minWorkMinutes, toleranceMinutes } = input.customSchedule;
      Object.assign(employee, {
        scheduleId: null,
        customWindowStart: windowStart,
        customWindowEnd: windowEnd,
        customMinWorkMinutes: minWorkMinutes,
        customToleranceMinutes: toleranceMinutes,
      });
      return;
    }
    const schedule = input.scheduleId
      ? await this.schedules.findOneBy({ id: input.scheduleId })
      : await this.schedules.findOneBy({ isDefault: true });
    if (!schedule) throw appError('VALIDATION', 400, 'Choose a work schedule');
    Object.assign(employee, { scheduleId: schedule.id, ...clearCustom });
  }

  private async lookups(rows: Employee[]): Promise<Lookups> {
    const ids = (pick: (e: Employee) => string | null) => [
      ...new Set(rows.map(pick).filter((id): id is string => id !== null)),
    ];
    const [departments, positions, schedules] = await Promise.all([
      this.departments.findBy({ id: In(ids((e) => e.departmentId)) }),
      this.positions.findBy({ id: In(ids((e) => e.positionId)) }),
      this.schedules.findBy({ id: In(ids((e) => e.scheduleId)) }),
    ]);
    const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((i) => [i.id, i]));
    return {
      departments: byId(departments),
      positions: byId(positions),
      schedules: byId(schedules),
    };
  }

  private toDto(e: Employee, { departments, positions, schedules }: Lookups): EmployeeDto {
    const named = e.scheduleId ? (schedules.get(e.scheduleId) ?? null) : null;
    const { schedule, scheduleName } = resolveSchedule(e, named);
    return {
      id: e.id,
      employeeNumber: e.employeeNumber,
      fullName: e.fullName,
      email: e.email,
      phone: e.phone,
      department: { id: e.departmentId, name: departments.get(e.departmentId)?.name ?? '' },
      position: { id: e.positionId, name: positions.get(e.positionId)?.name ?? '' },
      scheduleMode: e.scheduleId ? 'NAMED' : 'CUSTOM',
      scheduleId: e.scheduleId,
      scheduleName,
      schedule,
      locationRequired: e.locationRequired,
      annualLeaveDays: e.annualLeaveDays,
      hireDate: e.hireDate,
    };
  }
}
