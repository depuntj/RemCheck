import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { appError, type AccessTokenPayload } from '@remcheck/contracts';
import { CLOCK, type Clock } from '@remcheck/common';
import type { User } from '../users/user.entity.js';
import { RefreshToken } from './refresh-token.entity.js';

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

@Injectable()
export class TokenService {
  constructor(
    @InjectRepository(RefreshToken) private readonly tokens: Repository<RefreshToken>,
    private readonly jwt: JwtService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async issue(user: User): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      employeeId: user.employeeId,
      role: user.role,
      ...(user.mustChangePassword ? { mustChangePassword: true } : {}),
    };
    const refreshToken = randomBytes(32).toString('base64url');
    await this.tokens.insert({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(this.clock().getTime() + REFRESH_TTL_MS),
      revokedAt: null,
    });
    return { accessToken: await this.jwt.signAsync(payload), refreshToken };
  }

  /** Revokes the token and returns its owner; replaying a revoked token revokes every session of that user. */
  async consume(refreshToken: string): Promise<string> {
    const token = await this.tokens.findOneBy({ tokenHash: sha256(refreshToken) });
    if (!token) throw this.invalid();
    if (token.revokedAt !== null) {
      await this.revokeAllFor(token.userId);
      throw this.invalid();
    }
    if (token.expiresAt <= this.clock()) throw this.invalid();
    const { affected } = await this.tokens.update(
      { id: token.id, revokedAt: IsNull() },
      { revokedAt: this.clock() },
    );
    if (!affected) throw this.invalid();
    return token.userId;
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.tokens.update(
      { tokenHash: sha256(refreshToken), revokedAt: IsNull() },
      { revokedAt: this.clock() },
    );
  }

  async revokeAllFor(userId: string): Promise<void> {
    await this.tokens.update({ userId, revokedAt: IsNull() }, { revokedAt: this.clock() });
  }

  private invalid() {
    return appError('UNAUTHORIZED', 401, 'Session expired, please sign in again');
  }
}
