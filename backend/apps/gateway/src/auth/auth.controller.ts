import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { P, type Actor, type Session, type SessionUser } from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { RpcClient } from '../rpc/rpc-client.js';
import { ChangePasswordDto, LoginDto } from './auth.dto.js';
import { CurrentActor, DuringPasswordChange, Public } from './decorators.js';

export const REFRESH_COOKIE = 'refresh_token';
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function cookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/api/auth',
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly rpc: RpcClient) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Audit('auth.login')
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response) {
    const session = await this.rpc.send<Session>('auth', P.AUTH_LOGIN, null, body);
    return this.respond(session, res);
  }

  /**
   * A visitor without the cookie simply has no session to restore, which every first page
   * load checks, so it is answered with 204 rather than an error the browser would log.
   */
  @Public()
  @Audit(null)
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!refreshToken) {
      res.status(204);
      return;
    }
    try {
      const session = await this.rpc.send<Session>('auth', P.AUTH_REFRESH, null, { refreshToken });
      return this.respond(session, res);
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, cookieOptions());
      throw err;
    }
  }

  @Public()
  @Audit(null)
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (refreshToken) await this.rpc.send('auth', P.AUTH_LOGOUT, null, { refreshToken });
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
  }

  @ApiBearerAuth()
  @DuringPasswordChange()
  @Get('me')
  me(@CurrentActor() actor: Actor) {
    return this.rpc.send<SessionUser>('auth', P.AUTH_ME, actor);
  }

  @ApiBearerAuth()
  @Audit('auth.changePassword')
  @DuringPasswordChange()
  @Post('change-password')
  @HttpCode(200)
  async changePassword(
    @CurrentActor() actor: Actor,
    @Body() body: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.rpc.send<Session>('auth', P.AUTH_CHANGE_PASSWORD, actor, body);
    return this.respond(session, res);
  }

  private respond({ accessToken, refreshToken, user }: Session, res: Response) {
    res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions(), maxAge: REFRESH_MAX_AGE_MS });
    return { accessToken, user };
  }
}
