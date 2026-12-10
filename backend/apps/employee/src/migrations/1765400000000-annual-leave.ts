import { TableColumn, type MigrationInterface, type QueryRunner } from 'typeorm';

export class AnnualLeave1765400000000 implements MigrationInterface {
  name = 'AnnualLeave1765400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'employees',
      new TableColumn({ name: 'annual_leave_days', type: 'smallint', default: 12 }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('employees', 'annual_leave_days');
  }
}
