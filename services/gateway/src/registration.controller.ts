import { Body, Controller, Get, Header, Headers, HttpCode, HttpException, Post, Req, Res, ServiceUnavailableException } from '@nestjs/common';
import { fromJson, toJson, RegistrationResponseSchema } from '@roommate-contracts/accounts';
import type { Request, Response } from 'express';
import { AccountsRegistration } from './accounts-registration.js';
import { requireWebOrigin } from './browser-request.js';
import { googleCookie, googleFlowTtl, GoogleSignup, googleSignupPath } from './google-signup.js';

const cookieSettings = { httpOnly: true, sameSite: 'lax', path: googleSignupPath } as const;

@Controller('registration')
export class RegistrationController {
  constructor(private readonly accounts: AccountsRegistration, private readonly google: GoogleSignup) {}

  @Get('options')
  @Header('Cache-Control', 'no-store')
  options() {
    return { google: this.google.enabled };
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @HttpCode(202)
  async register(@Body() body: unknown, @Headers('idempotency-key') key?: string) {
    const response = await this.accounts.post('', body, 202, key);
    try {
      return toJson(RegistrationResponseSchema, fromJson(RegistrationResponseSchema, response as never));
    } catch {
      throw new ServiceUnavailableException('Invalid response from registration service.');
    }
  }

  @Post('verify-email')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async verifyEmail(@Body() body: unknown) {
    const result = await this.accounts.post('/verify-email', body, 200);
    if ((result as { status?: unknown } | null)?.status !== 'active') throw new ServiceUnavailableException('Invalid activation response.');
    return { status: 'active' };
  }

  @Post('oauth/google')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async startGoogle(@Body() body: unknown, @Res({ passthrough: true }) response: Response) {
    const flow = await this.google.begin(body);
    response.cookie(googleCookie, flow.state, { ...cookieSettings, secure: flow.secure, maxAge: googleFlowTtl });
    return { authorizationUrl: flow.url };
  }

  @Post('forgot-password')
  @Header('Cache-Control', 'no-store')
  @HttpCode(202)
  async forgotPassword(@Body() body: unknown, @Req() request: Request) {
    requireWebOrigin(request);
    await this.accounts.post('/forgot-password', body, 202);
    return {};
  }

  @Post('reset-password')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async resetPassword(@Body() body: unknown, @Req() request: Request) {
    requireWebOrigin(request);
    await this.accounts.post('/reset-password', body, 200);
    return {};
  }

  @Get('oauth/google/callback')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  async finishGoogle(@Req() request: Request, @Res() response: Response) {
    const query = request.originalUrl.indexOf('?');
    const params = new URLSearchParams(query < 0 ? '' : request.originalUrl.slice(query + 1));
    const state = request.headers.cookie?.split(';').map((value) => value.trim())
      .find((value) => value.startsWith(`${googleCookie}=`))?.slice(googleCookie.length + 1);
    response.clearCookie(googleCookie, cookieSettings);
    try {
      const identity = await this.google.complete(params, state);
      await this.accounts.post('/oauth', identity, 202);
      response.redirect(303, '/signup?google=check-email');
    } catch (error) {
      const conflict = error instanceof HttpException && error.getStatus() === 409;
      response.redirect(303, conflict ? '/signup?google=conflict' : '/signup?google=failed');
    }
  }
}
