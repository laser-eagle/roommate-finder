import {
  BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Put,
} from '@nestjs/common';
import { parseUuid } from '@roommate/service-runtime/node';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
import { accountOperations } from './generated/account-operations.js';
import { AccountSettings } from './account-settings.js';
import { accountPolicy, type AccountContext } from './account-policy.js';
import { AccountRequest, AccountEmailAccess } from './account-request-context.js';

@Controller('internal/account-settings')
export class AccountSettingsController {
  constructor(private readonly settings: AccountSettings) {}

  @AccountEmailAccess('discover')
  @Get('permissions')
  async permissions(@AccountRequest() context: AccountContext) {
    return { permissions: await accountPolicy.grants(context) };
  }

  @AccountEmailAccess(accountOperations.loadEmails.permission)
  @Get('emails')
  list(@AccountRequest() context: AccountContext) {
    return this.settings.list(context);
  }

  @AccountEmailAccess(accountOperations.addEmail.permission)
  @Post('emails')
  @HttpCode(204)
  addEmail(@Body('email') email: unknown, @AccountRequest() context: AccountContext) {
    return this.settings.addEmail(context, email);
  }

  @AccountEmailAccess(accountOperations.makePrimaryEmail.permission)
  @Put('emails/:emailUuid/primary')
  @HttpCode(204)
  makePrimary(@Param('emailUuid') emailUuid: string, @AccountRequest() context: AccountContext) {
    let id;
    try { id = parseUuid(emailUuid); }
    catch { throw new BadRequestException('Invalid email address identifier.'); }
    return this.settings.makePrimary(context, id);
  }
}

@Controller('internal/account-settings')
export class EmailVerificationController {
  constructor(private readonly settings: AccountSettings) {}

  @Post('emails/verify')
  @RequireAccess('EmailVerification', 'redeem')
  @HttpCode(204)
  verify(@Body('token') proof: unknown) {
    return this.settings.verifyEmail(proof);
  }
}
