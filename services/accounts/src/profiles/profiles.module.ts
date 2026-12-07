import { Module } from '@nestjs/common';
import { ProfilesClient } from './profiles-client.js';

@Module({
  providers: [ProfilesClient],
  exports: [ProfilesClient],
})
export class ProfilesModule {}
