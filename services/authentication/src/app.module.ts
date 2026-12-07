import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { CredentialProvisioner } from './credential-provisioner.js';
import { PasswordHasher } from './password-hasher.js';
import { RegistrationPrincipal } from './registration-principal.js';
import { PasswordSessions } from './password-sessions.js';
import { PasswordRecovery } from './password-recovery.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { DatabaseModule } from './persistence/database.module.js';

@Module({
  imports: [ActorAuthModule.forAudience('roommate:authentication'), DatabaseModule.register()],
  controllers: [AppController],
  providers: [AppService, CredentialProvisioner, PasswordHasher, RegistrationPrincipal, PasswordSessions, PasswordRecovery],
})
export class AppModule {}
