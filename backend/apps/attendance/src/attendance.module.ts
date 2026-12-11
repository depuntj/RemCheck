import { Module, type DynamicModule } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CLOCK,
  internalKey,
  intEnv,
  signingSerializer,
  systemClock,
  typeOrmOptions,
  type Clock,
} from '@remcheck/common';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance/attendance.service.js';
import { CorrectionsService } from './corrections/corrections.service.js';
import { ENTITIES } from './entities.js';
import { HolidaysService } from './holidays/holidays.service.js';
import { LeaveService } from './leave/leave.service.js';
import { Init1765270200000 } from './migrations/1765270200000-init.js';
import { Leave1765300000000 } from './migrations/1765300000000-leave.js';
import { AnnualHolidays1765500000000 } from './migrations/1765500000000-annual-holidays.js';
import { OvertimeService } from './overtime/overtime.service.js';
import { AccountDirectory, AUTH_SERVICE } from './peers/account-directory.js';
import { EMPLOYEE_SERVICE, EmployeeDirectory } from './peers/employee-directory.js';
import { PhotoStore } from './photos/photo-store.js';
import { AttendanceQueryService } from './reports/attendance-query.service.js';
import { DashboardService } from './reports/dashboard.service.js';
import { EmployeeMonthService } from './reports/employee-month.service.js';
import { YearlyReportService } from './reports/yearly-report.service.js';

const tcpClient = (name: string, prefix: string, defaultPort: number) => ({
  name,
  useFactory: () => ({
    transport: Transport.TCP as const,
    options: {
      host: process.env[`${prefix}_TCP_HOST`] ?? '127.0.0.1',
      port: intEnv(`${prefix}_TCP_PORT`, defaultPort),
      serializer: signingSerializer(internalKey()),
    },
  }),
});

@Module({})
export class AttendanceModule {
  static register({ clock = systemClock }: { clock?: Clock } = {}): DynamicModule {
    return {
      module: AttendanceModule,
      imports: [
        TypeOrmModule.forRootAsync({
          useFactory: () =>
            typeOrmOptions('ATTENDANCE', ENTITIES, [
              Init1765270200000,
              Leave1765300000000,
              AnnualHolidays1765500000000,
            ]),
        }),
        TypeOrmModule.forFeature(ENTITIES),
        ClientsModule.registerAsync([
          tcpClient(AUTH_SERVICE, 'AUTH', 4001),
          tcpClient(EMPLOYEE_SERVICE, 'EMPLOYEE', 4002),
        ]),
      ],
      controllers: [AttendanceController],
      providers: [
        { provide: CLOCK, useValue: clock },
        AccountDirectory,
        EmployeeDirectory,
        PhotoStore,
        HolidaysService,
        LeaveService,
        AttendanceService,
        AttendanceQueryService,
        DashboardService,
        YearlyReportService,
        EmployeeMonthService,
        OvertimeService,
        CorrectionsService,
      ],
    };
  }
}
