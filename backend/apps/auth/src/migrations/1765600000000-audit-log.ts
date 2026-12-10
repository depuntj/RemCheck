import { Table, TableIndex, type MigrationInterface, type QueryRunner } from 'typeorm';

const varchar = (name: string, length: number, isNullable = true) => ({
  name,
  type: 'varchar',
  length: String(length),
  isNullable,
});

export class AuditLog1765600000000 implements MigrationInterface {
  name = 'AuditLog1765600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'audit_logs',
        columns: [
          { ...varchar('id', 36, false), isPrimary: true },
          { name: 'at', type: 'timestamp', precision: 3, default: 'CURRENT_TIMESTAMP(3)' },
          varchar('action', 40, false),
          varchar('actor_user_id', 36),
          varchar('actor_name', 150),
          varchar('actor_email', 255),
          varchar('actor_role', 20),
          varchar('target_id', 36),
          varchar('target_label', 255),
          varchar('outcome', 10, false),
          { name: 'status_code', type: 'smallint' },
          varchar('error_code', 40),
          varchar('reason', 255),
          varchar('ip', 45),
        ],
      }),
    );
    await queryRunner.createIndex(
      'audit_logs',
      new TableIndex({ name: 'IDX_audit_logs_at', columnNames: ['at'] }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('audit_logs');
  }
}
