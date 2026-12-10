import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { typeOrmOptions } from '@remcheck/common';
import { EmployeeController } from './employee.controller.js';
import { EmployeesService } from './employees/employees.service.js';
import { Department, Employee, Position, WorkSchedule } from './entities.js';
import { MasterDataService } from './master-data/master-data.service.js';
import { Init1765270100000 } from './migrations/1765270100000-init.js';
import { AnnualLeave1765400000000 } from './migrations/1765400000000-annual-leave.js';

const entities = [Department, Position, WorkSchedule, Employee];

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () =>
        typeOrmOptions('EMPLOYEE', entities, [Init1765270100000, AnnualLeave1765400000000]),
    }),
    TypeOrmModule.forFeature(entities),
  ],
  controllers: [EmployeeController],
  providers: [EmployeesService, MasterDataService],
})
export class EmployeeModule {}
