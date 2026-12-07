import { Module } from '@nestjs/common';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { DatabaseModule } from './persistence/database.module.js';
import { RegistrationModule } from './registration/registration.module.js';
import { SessionModule } from './session/session.module.js';
import { AccountSettingsModule } from './account-settings/account-settings.module.js';

@Module({
  imports: [
    ActorAuthModule.forAudience('roommate:accounts'),
    DatabaseModule.register(),
    RegistrationModule,
    SessionModule,
    AccountSettingsModule,
  ],
})
export class AppModule {}
