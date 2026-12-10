import { TableColumn, type MigrationInterface, type QueryRunner } from 'typeorm';

export class AnnualHolidays1765500000000 implements MigrationInterface {
  name = 'AnnualHolidays1765500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'holidays',
      new TableColumn({ name: 'is_annual', type: 'boolean', default: false }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('holidays', 'is_annual');
  }
}
