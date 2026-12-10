import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { P, type AccountDto, type Actor, type Page } from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { ResetPasswordDto, SetRoleDto } from '../auth/auth.dto.js';
import { CurrentActor, Roles } from '../auth/decorators.js';
import { PageQueryDto } from '../http/query.dto.js';
import { RpcClient } from '../rpc/rpc-client.js';

@ApiTags('accounts')
@ApiBearerAuth()
@Roles('IT_ADMIN')
@Controller('accounts')
export class AccountsController {
  constructor(private readonly rpc: RpcClient) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() query: PageQueryDto) {
    return this.rpc.send<Page<AccountDto>>('auth', P.ACCOUNTS_LIST, actor, query);
  }

  @Audit('account.setRole')
  @Patch(':id/role')
  setRole(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() body: SetRoleDto,
  ) {
    return this.rpc.send<AccountDto>('auth', P.ACCOUNTS_SET_ROLE, actor, { userId, ...body });
  }

  @Audit('account.resetPassword')
  @Post(':id/reset-password')
  @HttpCode(204)
  async resetPassword(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() body: ResetPasswordDto,
  ) {
    await this.rpc.send('auth', P.ACCOUNTS_RESET_PASSWORD, actor, { userId, ...body });
  }

  @Audit('account.lock')
  @Post(':id/lock')
  @HttpCode(200)
  lock(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) userId: string) {
    return this.rpc.send<AccountDto>('auth', P.ACCOUNTS_LOCK, actor, { userId });
  }

  @Audit('account.unlock')
  @Post(':id/unlock')
  @HttpCode(200)
  unlock(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) userId: string) {
    return this.rpc.send<AccountDto>('auth', P.ACCOUNTS_UNLOCK, actor, { userId });
  }
}
