import { Module, type DynamicModule } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CLOCK, intEnv, systemClock, typeOrmOptions, type Clock } from '@remcheck/common';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance/attendance.service.js';
import { EMPLOYEE_SERVICE, EmployeeDirectory } from './employee-directory.js';
import { ENTITIES } from './entities.js';
import { HolidaysService } from './holidays/holidays.service.js';
import { Init1765270200000 } from './migrations/1765270200000-init.js';
import { PhotoStore } from './photos/photo-store.js';

@Module({})
export class AttendanceModule {
  static register({ clock = systemClock }: { clock?: Clock } = {}): DynamicModule {
    return {
      module: AttendanceModule,
      imports: [
        TypeOrmModule.forRootAsync({
          useFactory: () => typeOrmOptions('ATTENDANCE', ENTITIES, [Init1765270200000]),
        }),
        TypeOrmModule.forFeature(ENTITIES),
        ClientsModule.registerAsync([
          {
            name: EMPLOYEE_SERVICE,
            useFactory: () => ({
              transport: Transport.TCP as const,
              options: {
                host: process.env.EMPLOYEE_TCP_HOST ?? '127.0.0.1',
                port: intEnv('EMPLOYEE_TCP_PORT', 4002),
              },
            }),
          },
        ]),
      ],
      controllers: [AttendanceController],
      providers: [
        { provide: CLOCK, useValue: clock },
        AttendanceService,
        EmployeeDirectory,
        HolidaysService,
        PhotoStore,
      ],
    };
  }
}
