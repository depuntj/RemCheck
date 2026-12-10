import { Table, type MigrationInterface, type QueryRunner, type TableColumnOptions } from 'typeorm';

const varchar = (name: string, length: number, isNullable = false): TableColumnOptions => ({
  name,
  type: 'varchar',
  length: String(length),
  isNullable,
});

export class Leave1765300000000 implements MigrationInterface {
  name = 'Leave1765300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'leave_requests',
        columns: [
          { ...varchar('id', 36), isPrimary: true },
          varchar('employee_id', 36),
          varchar('type', 10),
          { name: 'start_date', type: 'date' },
          { name: 'end_date', type: 'date' },
          { name: 'days', type: 'smallint' },
          varchar('reason', 500),
          varchar('status', 10),
          varchar('decided_by', 36, true),
          { name: 'decided_at', type: 'timestamp', isNullable: true },
          varchar('decision_note', 500, true),
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
        indices: [{ columnNames: ['employee_id', 'start_date'] }, { columnNames: ['status'] }],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('leave_requests');
  }
}
