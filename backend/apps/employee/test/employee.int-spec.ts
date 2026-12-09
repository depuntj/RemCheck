import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor, EmployeeInput } from '@remcheck/contracts';
import { errorCodeOf } from '../../../test/rpc.js';
import { EmployeeModule } from '../src/employee.module.js';
import { EmployeesService } from '../src/employees/employees.service.js';
import { MasterDataService } from '../src/master-data/master-data.service.js';

const hr: Actor = { userId: 'u-hr', employeeId: 'e-hr', role: 'HR_ADMIN' };
const staff: Actor = { userId: 'u-staff', employeeId: 'e-staff', role: 'EMPLOYEE' };

describe('employee service', () => {
  let employees: EmployeesService;
  let master: MasterDataService;
  let db: DataSource;
  let departmentId: string;
  let positionId: string;
  let defaultScheduleId: string;

  const input = (overrides: Partial<EmployeeInput> = {}): EmployeeInput => ({
    employeeNumber: 'DX-0001',
    fullName: 'Budi Santoso',
    email: 'budi@remcheck.test',
    departmentId,
    positionId,
    hireDate: '2025-01-06',
    ...overrides,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [EmployeeModule] }).compile();
    employees = moduleRef.get(EmployeesService);
    master = moduleRef.get(MasterDataService);
    db = moduleRef.get(DataSource);
  });

  afterAll(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    for (const table of ['employees', 'positions', 'departments', 'work_schedules']) {
      await db.query(`DELETE FROM ${table}`);
    }
    departmentId = (await master.createDepartment(hr, { name: 'Finance', code: 'FIN' })).id;
    positionId = (await master.createPosition(hr, { name: 'Accountant', departmentId })).id;
    defaultScheduleId = (
      await master.createSchedule(hr, {
        name: 'Reguler',
        windowStart: 420,
        windowEnd: 1080,
        minWorkMinutes: 480,
        toleranceMinutes: 15,
        isDefault: true,
      })
    ).id;
  });

  it('gives a new employee the default schedule and requires location', async () => {
    const employee = await employees.create(hr, input());
    expect(employee.scheduleId).toBe(defaultScheduleId);
    expect(employee.scheduleMode).toBe('NAMED');
    expect(employee.locationRequired).toBe(true);
    expect(employee.department.name).toBe('Finance');
  });

  it('stores a custom schedule and resolves it as effective', async () => {
    const custom = { windowStart: 420, windowEnd: 1080, minWorkMinutes: 180, toleranceMinutes: 15 };
    const employee = await employees.create(
      hr,
      input({ scheduleMode: 'CUSTOM', customSchedule: custom, locationRequired: false }),
    );
    expect(await employees.effectiveSchedule(employee.id)).toEqual({
      schedule: custom,
      scheduleName: null,
      locationRequired: false,
    });
  });

  it('refuses an invalid custom schedule', async () => {
    const bad = { windowStart: 600, windowEnd: 540, minWorkMinutes: 60, toleranceMinutes: 0 };
    expect(
      await errorCodeOf(
        employees.create(hr, input({ scheduleMode: 'CUSTOM', customSchedule: bad })),
      ),
    ).toBe('VALIDATION');
  });

  it('refuses a position from another department', async () => {
    const otherDept = (await master.createDepartment(hr, { name: 'IT', code: 'IT' })).id;
    const otherPosition = (
      await master.createPosition(hr, { name: 'Engineer', departmentId: otherDept })
    ).id;
    expect(await errorCodeOf(employees.create(hr, input({ positionId: otherPosition })))).toBe(
      'VALIDATION',
    );
  });

  it('refuses duplicate employee numbers and emails', async () => {
    await employees.create(hr, input());
    expect(await errorCodeOf(employees.create(hr, input({ email: 'other@remcheck.test' })))).toBe(
      'CONFLICT',
    );
    expect(await errorCodeOf(employees.create(hr, input({ employeeNumber: 'DX-0002' })))).toBe(
      'CONFLICT',
    );
  });

  it('refuses to delete a department or schedule in use', async () => {
    await employees.create(hr, input());
    expect(await errorCodeOf(master.deleteDepartment(hr, { id: departmentId }))).toBe('IN_USE');
    expect(await errorCodeOf(master.deleteSchedule(hr, { id: defaultScheduleId }))).toBe('IN_USE');
  });

  it('hides a soft-deleted employee from lists but keeps it for history', async () => {
    const employee = await employees.create(hr, input());
    await employees.remove(hr, { id: employee.id });
    expect((await employees.list(hr, {})).total).toBe(0);
    expect(await employees.activeIds()).toEqual([]);
    const [summary] = await employees.getMany({ ids: [employee.id] });
    expect(summary).toMatchObject({ fullName: 'Budi Santoso', isDeleted: true });
  });

  it('searches by name and filters by department', async () => {
    await employees.create(hr, input());
    await employees.create(
      hr,
      input({ employeeNumber: 'DX-0002', email: 'sari@remcheck.test', fullName: 'Sari Dewi' }),
    );
    expect((await employees.list(hr, { search: 'sari' })).items.map((e) => e.fullName)).toEqual([
      'Sari Dewi',
    ]);
    expect((await employees.list(hr, { departmentId })).total).toBe(2);
  });

  it('lets only admins manage employees', async () => {
    expect(await errorCodeOf(employees.create(staff, input()))).toBe('FORBIDDEN');
    expect(await errorCodeOf(master.createDepartment(staff, { name: 'X', code: 'X' }))).toBe(
      'FORBIDDEN',
    );
  });

  it('moves the default flag when a new default schedule is created', async () => {
    const flexible = await master.createSchedule(hr, {
      name: 'Fleksibel',
      windowStart: 420,
      windowEnd: 1080,
      minWorkMinutes: 360,
      toleranceMinutes: 15,
      isDefault: true,
    });
    const schedules = await master.listSchedules();
    expect(schedules.filter((s) => s.isDefault).map((s) => s.id)).toEqual([flexible.id]);
  });
});
