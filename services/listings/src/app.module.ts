import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { SavedListingsController, SavedListings } from './saved-listings.js';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { DatabaseModule } from './persistence/database.module.js';

@Module({
  imports: [ActorAuthModule.forAudience('roommate:listings'), DatabaseModule.register()],
  controllers: [AppController, SavedListingsController],
  providers: [AppService, SavedListings],
})
export class AppModule {}
