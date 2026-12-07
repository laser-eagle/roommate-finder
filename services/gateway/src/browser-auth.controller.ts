import { BadRequestException, Body, Controller, Get, Header, HttpCode, Post, Req, Res } from '@nestjs/common';
import { readCookie, requireWebOrigin } from './browser-request.js';
import type { Request, Response } from 'express';
import { browserSessionCookie, BrowserSessions } from './browser-sessions.js';
import { ProfileSettingsClient } from './profile-settings-client.js';
import { AccountSettingsClient } from './account-settings-client.js';

function cookieSettings(request: Request) {
  const origin = requireWebOrigin(request);
  return { httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https:'), path: '/' } as const;
}

@Controller('auth')
export class BrowserAuthController {
  constructor(private readonly sessions: BrowserSessions, private readonly settings: AccountSettingsClient, private readonly profiles: ProfileSettingsClient) {}

  @Post('login')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async login(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const settings = cookieSettings(request);
    const input = body as { email?: unknown; password?: unknown } | null;
    if (typeof input?.email !== 'string' || !input.email.trim() || input.email.trim().length > 254 ||
        typeof input.password !== 'string' || !input.password || [...input.password].length > 128) {
      throw new BadRequestException('Enter an email address and password.');
    }
    const session = await this.sessions.login(input.email.trim(), input.password, readCookie(request));
    response.cookie(browserSessionCookie, session.token, { ...settings, maxAge: session.lifetimeSeconds * 1000 });
  }

  @Get('session')
  @Header('Cache-Control', 'no-store')
  async current(@Req() request: Request) {
    const account = await this.sessions.current(readCookie(request));
    const [profile, emailPermissions] = await Promise.all([
      this.profiles.getName(account.accountUuid),
      this.settings.permissionsFor(account.accountUuid),
    ]);
    return { ...account, fullName: profile.fullName ?? null, permissions: [...profile.permissions, ...emailPermissions] };
  }

  @Post('logout')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const settings = cookieSettings(request);
    await this.sessions.logout(readCookie(request));
    response.clearCookie(browserSessionCookie, settings);
  }

  @Post('logout-all')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async logoutAll(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const settings = cookieSettings(request);
    await this.sessions.logoutAll(readCookie(request));
    response.clearCookie(browserSessionCookie, settings);
  }
}
