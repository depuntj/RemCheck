import { HttpException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { AccessTokenPayload, ErrorBody, ErrorCode, Role } from '@remcheck/contracts';
import { DURING_PASSWORD_CHANGE, IS_PUBLIC, ROLES, type ActorRequest } from './decorators.js';

function deny(
  statusCode: 401 | 403,
  message: string,
  code: ErrorCode = statusCode === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
): HttpException {
  const body: ErrorBody = { statusCode, code, message };
  return new HttpException(body, statusCode);
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<Request & ActorRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw deny(401, 'Please sign in');
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { algorithms: ['HS256'] });
    } catch {
      throw deny(401, 'Session expired, please sign in again');
    }
    request.actor = { userId: payload.sub, employeeId: payload.employeeId, role: payload.role };
    const duringChange = this.reflector.getAllAndOverride<boolean>(DURING_PASSWORD_CHANGE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (payload.mustChangePassword && !duringChange) {
      throw deny(403, 'Change your temporary password first', 'PASSWORD_CHANGE_REQUIRED');
    }
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true;
    const actor = context.switchToHttp().getRequest<ActorRequest>().actor;
    if (!actor || !roles.includes(actor.role)) {
      throw deny(403, 'You do not have access to this page');
    }
    return true;
  }
}
