import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { intEnv, requireEnv } from '@remcheck/common';
import { AccountsController } from './accounts/accounts.controller.js';
import { AdminAttendanceController } from './attendance/admin.controller.js';
import { MeController } from './attendance/me.controller.js';
import { OvertimeController } from './attendance/overtime.controller.js';
import { AttendanceRecordsController } from './attendance/photos.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { JwtAuthGuard, RolesGuard } from './auth/guards.js';
import { CorrectionsController } from './corrections/corrections.controller.js';
import { EmployeesController } from './employees/employees.controller.js';
import { OnboardingService } from './employees/onboarding.service.js';
import { HealthController } from './health.controller.js';
import { LeaveController } from './leave/leave.controller.js';
import { ReportsController } from './reports/reports.controller.js';
import { DepartmentsController } from './master-data/departments.controller.js';
import { HolidaysController } from './master-data/holidays.controller.js';
import { PositionsController } from './master-data/positions.controller.js';
import { SchedulesController } from './master-data/schedules.controller.js';
import { ATTENDANCE_SERVICE, AUTH_SERVICE, EMPLOYEE_SERVICE, RpcClient } from './rpc/rpc-client.js';

const tcpClient = (name: string, prefix: string, defaultPort: number) => ({
  name,
  useFactory: () => ({
    transport: Transport.TCP as const,
    options: {
      host: process.env[`${prefix}_TCP_HOST`] ?? '127.0.0.1',
      port: intEnv(`${prefix}_TCP_PORT`, defaultPort),
    },
  }),
});

@Module({
  imports: [
    ClientsModule.registerAsync([
      tcpClient(AUTH_SERVICE, 'AUTH', 4001),
      tcpClient(EMPLOYEE_SERVICE, 'EMPLOYEE', 4002),
      tcpClient(ATTENDANCE_SERVICE, 'ATTENDANCE', 4003),
    ]),
    JwtModule.registerAsync({ useFactory: () => ({ secret: requireEnv('JWT_SECRET') }) }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
  ],
  controllers: [
    HealthController,
    AuthController,
    AccountsController,
    EmployeesController,
    DepartmentsController,
    PositionsController,
    SchedulesController,
    HolidaysController,
    MeController,
    // Before the records controller, so /attendance/dashboard is not read as an id.
    AdminAttendanceController,
    ReportsController,
    AttendanceRecordsController,
    OvertimeController,
    CorrectionsController,
    LeaveController,
  ],
  providers: [
    RpcClient,
    OnboardingService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class GatewayModule {}
