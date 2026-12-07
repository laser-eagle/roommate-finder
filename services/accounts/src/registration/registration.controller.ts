import { RequireAccess } from '@roommate/service-runtime/nest-access';
import type { VerifiedContext } from '@roommate/service-runtime/request-context';
import { RequestIdentity } from '@roommate/service-runtime/nest-actor';
import {Body,Controller,Headers,HttpCode,Post} from '@nestjs/common';
import {toJson,RegistrationResponseSchema} from '@roommate-contracts/accounts';
import {RegistrationService} from './registration.service.js';
import {EmailActivation} from './email-activation.js';
import { PasswordReset } from './password-reset.js';

@Controller('registration')
export class RegistrationController {
  constructor(private readonly registration:RegistrationService, private readonly activation: EmailActivation,
    private readonly recovery: PasswordReset) {}
  @Post()
  @RequireAccess('Registration', 'createPassword')
  @HttpCode(202)
  async register(@Body() body:unknown,@Headers('idempotency-key') key:string,@RequestIdentity() context: VerifiedContext) {
    return toJson(RegistrationResponseSchema,await this.registration.register(body,key,context));
  }

  @Post('verify-email')
  @RequireAccess('Registration', 'activate')
  @HttpCode(200)
  async verifyEmail(@Body() body: unknown, @RequestIdentity() context: VerifiedContext) {
    return this.activation.verify(body, context);
  }

  @Post('oauth')
  @RequireAccess('Registration', 'createOAuth')
  @HttpCode(202)
  async registerOAuth(@Body() body: unknown, @RequestIdentity() context: VerifiedContext) {
    return toJson(RegistrationResponseSchema, await this.registration.registerOAuth(body, context));
  }

  @Post('forgot-password')
  @RequireAccess('Registration', 'requestPasswordReset')
  @HttpCode(202)
  forgotPassword(@Body() body: { email?: unknown }, @RequestIdentity() context: VerifiedContext) {
    this.recovery.request(body, context);
    return {};
  }

  @Post('reset-password')
  @RequireAccess('Registration', 'resetPassword')
  @HttpCode(200)
  async resetPassword(@Body() body: { token?: unknown; password?: unknown }, @RequestIdentity() context: VerifiedContext) {
    await this.recovery.complete(body, context);
    return {};
  }
}
