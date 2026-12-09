import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { typeOrmOptions } from '@remcheck/common';
import { EmployeeController } from './employee.controller.js';
import { EmployeesService } from './employees/employees.service.js';
import { Department, Employee, Position, WorkSchedule } from './entities.js';
import { MasterDataService } from './master-data/master-data.service.js';
import { Init1765270100000 } from './migrations/1765270100000-init.js';

const entities = [Department, Position, WorkSchedule, Employee];

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => typeOrmOptions('EMPLOYEE', entities, [Init1765270100000]),
    }),
    TypeOrmModule.forFeature(entities),
  ],
  controllers: [EmployeeController],
  providers: [EmployeesService, MasterDataService],
})
export class EmployeeModule {}
