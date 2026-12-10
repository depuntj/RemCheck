import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CLOCK, requireEnv, systemClock, typeOrmOptions } from '@remcheck/common';
import { AccountsService } from './accounts/accounts.service.js';
import { AuditLog } from './audit/audit-log.entity.js';
import { AuditService } from './audit/audit.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { Init1765270000000 } from './migrations/1765270000000-init.js';
import { AuditLog1765600000000 } from './migrations/1765600000000-audit-log.js';
import { RefreshToken } from './tokens/refresh-token.entity.js';
import { TokenService } from './tokens/token.service.js';
import { User } from './users/user.entity.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () =>
        typeOrmOptions(
          'AUTH',
          [User, RefreshToken, AuditLog],
          [Init1765270000000, AuditLog1765600000000],
        ),
    }),
    TypeOrmModule.forFeature([User, RefreshToken, AuditLog]),
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: requireEnv('JWT_SECRET'),
        signOptions: { expiresIn: '15m' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AccountsService,
    AuditService,
    TokenService,
    { provide: CLOCK, useValue: systemClock },
  ],
  exports: [AuthService, AccountsService],
})
export class AuthModule {}
