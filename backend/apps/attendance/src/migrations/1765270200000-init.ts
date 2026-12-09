import { Table, type MigrationInterface, type QueryRunner, type TableColumnOptions } from 'typeorm';

const id: TableColumnOptions = { name: 'id', type: 'varchar', length: '36', isPrimary: true };
const timestamps: TableColumnOptions[] = [
  { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
  { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
];
const varchar = (name: string, length: number, isNullable = false): TableColumnOptions => ({
  name,
  type: 'varchar',
  length: String(length),
  isNullable,
});
const uuid = (name: string, isNullable = false) => varchar(name, 36, isNullable);
const at = (name: string, isNullable = true): TableColumnOptions => ({
  name,
  type: 'timestamp',
  isNullable,
});
const minutes = (name: string): TableColumnOptions => ({ name, type: 'smallint' });
const flag = (name: string, isNullable = false): TableColumnOptions => ({
  name,
  type: 'boolean',
  isNullable,
  ...(isNullable ? {} : { default: false }),
});
const evidence = (prefix: 'check_in' | 'check_out', isNullable: boolean): TableColumnOptions[] => [
  at(`${prefix}_at`, isNullable),
  varchar(`${prefix}_photo`, 120, isNullable),
  { name: `${prefix}_lat`, type: 'decimal', precision: 9, scale: 6, isNullable: true },
  { name: `${prefix}_lng`, type: 'decimal', precision: 9, scale: 6, isNullable: true },
  { name: `${prefix}_accuracy_m`, type: 'int', isNullable: true },
];

export class Init1765270200000 implements MigrationInterface {
  name = 'Init1765270200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'holidays',
        columns: [
          id,
          { name: 'date', type: 'date', isUnique: true },
          varchar('name', 100),
          ...timestamps,
        ],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'attendances',
        columns: [
          id,
          uuid('employee_id'),
          { name: 'work_date', type: 'date' },
          ...evidence('check_in', false),
          ...evidence('check_out', true),
          varchar('day_type', 10),
          minutes('window_start'),
          minutes('window_end'),
          minutes('min_work_minutes'),
          minutes('tolerance_minutes'),
          flag('is_late'),
          flag('is_short_hours', true),
          flag('is_corrected'),
          varchar('overtime_status', 10, true),
          uuid('overtime_reviewed_by', true),
          at('overtime_reviewed_at'),
          varchar('overtime_note', 500, true),
          ...timestamps,
        ],
        indices: [
          { columnNames: ['employee_id', 'work_date'], isUnique: true },
          { columnNames: ['work_date'] },
        ],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'corrections',
        columns: [
          id,
          uuid('attendance_id'),
          uuid('requested_by'),
          varchar('reason', 500),
          at('proposed_check_in_at'),
          at('proposed_check_out_at'),
          varchar('status', 10),
          uuid('hr_approved_by', true),
          at('hr_approved_at'),
          uuid('it_approved_by', true),
          at('it_approved_at'),
          uuid('rejected_by', true),
          at('rejected_at'),
          varchar('rejection_note', 500, true),
          at('applied_at'),
          ...timestamps,
        ],
        indices: [{ columnNames: ['attendance_id'] }, { columnNames: ['status'] }],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'attendance_revisions',
        columns: [
          id,
          uuid('attendance_id'),
          uuid('correction_id'),
          varchar('field', 40),
          varchar('old_value', 40, true),
          varchar('new_value', 40, true),
          { name: 'changed_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
        indices: [{ columnNames: ['attendance_id'] }],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['attendance_revisions', 'corrections', 'attendances', 'holidays']) {
      await queryRunner.dropTable(table);
    }
  }
}
