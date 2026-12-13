import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module.js';
import { ProfilesModule } from '../profiles/profiles.module.js';
import { RegistrationController } from './registration.controller.js';
import { RegistrationService } from './registration.service.js';
import { AuthenticationClient } from './authentication-client.js';
import { EmailActivation } from './email-activation.js';
import { PasswordReset } from './password-reset.js';

@Module({
  imports: [EmailModule, ProfilesModule],
  controllers: [RegistrationController],
  providers: [RegistrationService, AuthenticationClient, EmailActivation, PasswordReset],
})
export class RegistrationModule {}
