import { BadRequestException, Body, Controller, Get, Header, HttpCode, Param, Post, Put, Req } from '@nestjs/common';
import { parseUuid } from '@roommate/service-runtime/node';
import type { Request } from 'express';
import { readCookie, requireWebOrigin } from './browser-request.js';
import { BrowserSessions } from './browser-sessions.js';
import { AccountSettingsClient } from './account-settings-client.js';

@Controller('account')
export class AccountController {
  constructor(private readonly sessions: BrowserSessions, private readonly settings: AccountSettingsClient) {}

  @Get('emails')
  @Header('Cache-Control', 'no-store')
  async accountEmails(@Req() request: Request) {
    const owner = await this.sessions.requireAccountUuid(readCookie(request));
    return this.settings.request('GET', 'emails', owner);
  }

  @Post('emails')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async addEmail(@Body('email') email: unknown, @Req() request: Request) {
    requireWebOrigin(request);
    const owner = await this.sessions.requireAccountUuid(readCookie(request));
    await this.settings.request('POST', 'emails', owner, { email });
  }

  @Put('emails/:emailUuid/primary')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async makePrimary(@Param('emailUuid') emailUuid: string, @Req() request: Request) {
    requireWebOrigin(request);
    const owner = await this.sessions.requireAccountUuid(readCookie(request));
    let id;
    try { id = parseUuid(emailUuid); }
    catch { throw new BadRequestException('Invalid email address identifier.'); }
    await this.settings.request('PUT', `emails/${id}/primary`, owner);
  }

  @Post('emails/verify')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async verifyEmail(@Body('token') token: unknown, @Req() request: Request) {
    requireWebOrigin(request);
    await this.settings.request('POST', 'emails/verify', undefined, { token });
  }
}
