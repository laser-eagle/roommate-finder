import { Body, Controller, Header, Patch, Req } from '@nestjs/common';
import type { Request } from 'express';
import { readCookie, requireWebOrigin } from './browser-request.js';
import { BrowserSessions } from './browser-sessions.js';
import { ProfileSettingsClient } from './profile-settings-client.js';

@Controller('profile')
export class ProfileController {
  constructor(private readonly sessions: BrowserSessions, private readonly profiles: ProfileSettingsClient) {}

  @Patch('name')
  @Header('Cache-Control', 'no-store')
  async updateName(@Body('fullName') fullName: unknown, @Req() request: Request) {
    requireWebOrigin(request);
    const { accountUuid } = await this.sessions.current(readCookie(request));
    return this.profiles.updateName(accountUuid, fullName);
  }
}
