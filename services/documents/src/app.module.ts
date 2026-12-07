import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { DocumentStorageController } from './storage.controller.js';
import { OperatorFilesController } from './operator-files.controller.js';
import { AppService } from './app.service.js';
import { DatabaseModule } from './persistence/database.module.js';

@Module({
  imports: [ActorAuthModule.forAudience('roommate:documents'), DatabaseModule.register()],
  controllers: [AppController, DocumentStorageController, OperatorFilesController],
  providers: [AppService],
})
export class AppModule {}
