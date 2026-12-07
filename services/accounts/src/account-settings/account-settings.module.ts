import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module.js';
import { AccountSettingsController, EmailVerificationController } from './account-settings.controller.js';
import { AccountSettings } from './account-settings.js';

@Module({
  imports: [EmailModule],
  controllers: [AccountSettingsController, EmailVerificationController],
  providers: [AccountSettings],
})
export class AccountSettingsModule {}
