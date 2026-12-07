import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { DatabaseModule } from './persistence/database.module.js';

@Module({
  imports: [ActorAuthModule.forAudience('roommate:organizations'), DatabaseModule.register()],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
