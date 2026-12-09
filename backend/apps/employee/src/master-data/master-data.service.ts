import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository, type FindOptionsWhere, type ObjectLiteral } from 'typeorm';
import {
  appError,
  assertAdmin,
  type Actor,
  type DepartmentDto,
  type DepartmentInput,
  type IdRef,
  type PositionDto,
  type PositionInput,
  type WorkScheduleDto,
  type WorkScheduleInput,
} from '@remcheck/contracts';
import { isDuplicateKey } from '@remcheck/common';
import { Department, Employee, Position, WorkSchedule } from '../entities.js';
import { validateSchedule } from '../employees/effective-schedule.js';

async function saveUnique<T extends ObjectLiteral>(repo: Repository<T>, entity: T): Promise<T> {
  try {
    return await repo.save(entity);
  } catch (err) {
    if (isDuplicateKey(err)) throw appError('CONFLICT', 409, 'That name or code is already used');
    throw err;
  }
}

async function findOrFail<T extends ObjectLiteral>(repo: Repository<T>, id: string): Promise<T> {
  const entity = await repo.findOneBy({ id } as unknown as FindOptionsWhere<T>);
  if (!entity) throw appError('NOT_FOUND', 404, 'Record not found');
  return entity;
}

function toScheduleDto(s: WorkSchedule): WorkScheduleDto {
  return {
    id: s.id,
    name: s.name,
    windowStart: s.windowStart,
    windowEnd: s.windowEnd,
    minWorkMinutes: s.minWorkMinutes,
    toleranceMinutes: s.toleranceMinutes,
    isDefault: s.isDefault,
  };
}

@Injectable()
export class MasterDataService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(Position) private readonly positions: Repository<Position>,
    @InjectRepository(WorkSchedule) private readonly schedules: Repository<WorkSchedule>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
  ) {}

  async listDepartments(): Promise<DepartmentDto[]> {
    const rows = await this.departments.find({ order: { name: 'ASC' } });
    return rows.map(({ id, name, code }) => ({ id, name, code }));
  }

  async createDepartment(actor: Actor, input: DepartmentInput): Promise<DepartmentDto> {
    assertAdmin(actor, 'manage departments');
    const { id, name, code } = await saveUnique(
      this.departments,
      this.departments.create({ name: input.name.trim(), code: input.code.trim().toUpperCase() }),
    );
    return { id, name, code };
  }

  async updateDepartment(actor: Actor, input: IdRef & DepartmentInput): Promise<DepartmentDto> {
    assertAdmin(actor, 'manage departments');
    const department = await findOrFail(this.departments, input.id);
    department.name = input.name.trim();
    department.code = input.code.trim().toUpperCase();
    const { id, name, code } = await saveUnique(this.departments, department);
    return { id, name, code };
  }

  async deleteDepartment(actor: Actor, { id }: IdRef): Promise<void> {
    assertAdmin(actor, 'manage departments');
    await findOrFail(this.departments, id);
    const used =
      (await this.positions.existsBy({ departmentId: id })) ||
      (await this.employees.exists({ where: { departmentId: id }, withDeleted: true }));
    if (used) throw appError('IN_USE', 409, 'This department still has positions or employees');
    await this.departments.delete({ id });
  }

  async listPositions(): Promise<PositionDto[]> {
    const [rows, departments] = await Promise.all([
      this.positions.find({ order: { name: 'ASC' } }),
      this.departments.find(),
    ]);
    const names = new Map(departments.map((d) => [d.id, d.name]));
    return rows.map((p) => ({
      id: p.id,
      name: p.name,
      departmentId: p.departmentId,
      departmentName: names.get(p.departmentId) ?? '',
    }));
  }

  async createPosition(actor: Actor, input: PositionInput): Promise<PositionDto> {
    assertAdmin(actor, 'manage positions');
    const department = await this.requireDepartment(input.departmentId);
    const position = await saveUnique(
      this.positions,
      this.positions.create({ name: input.name.trim(), departmentId: department.id }),
    );
    return { ...input, id: position.id, name: position.name, departmentName: department.name };
  }

  async updatePosition(actor: Actor, input: IdRef & PositionInput): Promise<PositionDto> {
    assertAdmin(actor, 'manage positions');
    const position = await findOrFail(this.positions, input.id);
    const department = await this.requireDepartment(input.departmentId);
    if (position.departmentId !== department.id) {
      const used = await this.employees.exists({
        where: { positionId: position.id },
        withDeleted: true,
      });
      if (used) throw appError('IN_USE', 409, 'Move employees off this position first');
    }
    position.name = input.name.trim();
    position.departmentId = department.id;
    await saveUnique(this.positions, position);
    return {
      id: position.id,
      name: position.name,
      departmentId: department.id,
      departmentName: department.name,
    };
  }

  async deletePosition(actor: Actor, { id }: IdRef): Promise<void> {
    assertAdmin(actor, 'manage positions');
    await findOrFail(this.positions, id);
    if (await this.employees.exists({ where: { positionId: id }, withDeleted: true })) {
      throw appError('IN_USE', 409, 'This position still has employees');
    }
    await this.positions.delete({ id });
  }

  async listSchedules(): Promise<WorkScheduleDto[]> {
    const rows = await this.schedules.find({ order: { name: 'ASC' } });
    return rows.map(toScheduleDto);
  }

  createSchedule(actor: Actor, input: WorkScheduleInput): Promise<WorkScheduleDto> {
    assertAdmin(actor, 'manage schedules');
    return this.saveSchedule(this.schedules.create(), input);
  }

  async updateSchedule(actor: Actor, input: IdRef & WorkScheduleInput): Promise<WorkScheduleDto> {
    assertAdmin(actor, 'manage schedules');
    return this.saveSchedule(await findOrFail(this.schedules, input.id), input);
  }

  async deleteSchedule(actor: Actor, { id }: IdRef): Promise<void> {
    assertAdmin(actor, 'manage schedules');
    const schedule = await findOrFail(this.schedules, id);
    if (await this.employees.exists({ where: { scheduleId: id }, withDeleted: true })) {
      throw appError('IN_USE', 409, 'This schedule is still assigned to employees');
    }
    if (schedule.isDefault) {
      throw appError('VALIDATION', 400, 'Choose another default schedule before deleting this one');
    }
    await this.schedules.delete({ id });
  }

  private async saveSchedule(schedule: WorkSchedule, input: WorkScheduleInput) {
    validateSchedule(input);
    Object.assign(schedule, {
      name: input.name.trim(),
      windowStart: input.windowStart,
      windowEnd: input.windowEnd,
      minWorkMinutes: input.minWorkMinutes,
      toleranceMinutes: input.toleranceMinutes,
      isDefault: input.isDefault ?? schedule.isDefault ?? false,
    });
    const otherDefault = await this.schedules.existsBy(
      schedule.id ? { isDefault: true, id: Not(schedule.id) } : { isDefault: true },
    );
    if (!otherDefault) schedule.isDefault = true;
    return this.db.transaction(async (tx) => {
      const repo = tx.getRepository(WorkSchedule);
      const saved = await saveUnique(repo, schedule);
      if (saved.isDefault) {
        await repo.update({ isDefault: true, id: Not(saved.id) }, { isDefault: false });
      }
      return toScheduleDto(saved);
    });
  }

  private async requireDepartment(id: string): Promise<Department> {
    const department = await this.departments.findOneBy({ id });
    if (!department) throw appError('VALIDATION', 400, 'Unknown department');
    return department;
  }
}
