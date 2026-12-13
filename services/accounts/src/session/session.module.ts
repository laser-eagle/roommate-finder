import { Module } from '@nestjs/common';
import { SessionAccountController } from './session-account.controller.js';

@Module({
  controllers: [SessionAccountController],
})
export class SessionModule {}
