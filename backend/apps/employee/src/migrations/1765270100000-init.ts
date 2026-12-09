import { Table, type MigrationInterface, type QueryRunner, type TableColumnOptions } from 'typeorm';

const id: TableColumnOptions = { name: 'id', type: 'varchar', length: '36', isPrimary: true };
const timestamps: TableColumnOptions[] = [
  { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
  { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
];
const uuid = (name: string, isNullable = false): TableColumnOptions => ({
  name,
  type: 'varchar',
  length: '36',
  isNullable,
});
const minutes = (name: string, isNullable = false): TableColumnOptions => ({
  name,
  type: 'smallint',
  isNullable,
});

export class Init1765270100000 implements MigrationInterface {
  name = 'Init1765270100000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'departments',
        columns: [
          id,
          { name: 'name', type: 'varchar', length: '100', isUnique: true },
          { name: 'code', type: 'varchar', length: '20', isUnique: true },
          ...timestamps,
        ],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'positions',
        columns: [
          id,
          { name: 'name', type: 'varchar', length: '100' },
          uuid('department_id'),
          ...timestamps,
        ],
        indices: [{ columnNames: ['department_id', 'name'], isUnique: true }],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'work_schedules',
        columns: [
          id,
          { name: 'name', type: 'varchar', length: '100', isUnique: true },
          minutes('window_start'),
          minutes('window_end'),
          minutes('min_work_minutes'),
          minutes('tolerance_minutes'),
          { name: 'is_default', type: 'boolean', default: false },
          ...timestamps,
        ],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'employees',
        columns: [
          id,
          { name: 'employee_number', type: 'varchar', length: '20', isUnique: true },
          { name: 'full_name', type: 'varchar', length: '150' },
          { name: 'email', type: 'varchar', length: '255', isUnique: true },
          { name: 'phone', type: 'varchar', length: '30', isNullable: true },
          uuid('department_id'),
          uuid('position_id'),
          uuid('schedule_id', true),
          minutes('custom_window_start', true),
          minutes('custom_window_end', true),
          minutes('custom_min_work_minutes', true),
          minutes('custom_tolerance_minutes', true),
          { name: 'location_required', type: 'boolean', default: true },
          { name: 'hire_date', type: 'date' },
          { name: 'deleted_at', type: 'timestamp', isNullable: true },
          ...timestamps,
        ],
        indices: [{ columnNames: ['department_id'] }, { columnNames: ['schedule_id'] }],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['employees', 'work_schedules', 'positions', 'departments']) {
      await queryRunner.dropTable(table);
    }
  }
}
