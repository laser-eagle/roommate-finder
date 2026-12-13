import { Module } from '@nestjs/common';
import { ActivationMailer } from './activation-mailer.js';

@Module({
  providers: [ActivationMailer],
  exports: [ActivationMailer],
})
export class EmailModule {}
