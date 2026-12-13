import { Module } from '@nestjs/common';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { DatabaseModule } from './persistence/database.module.js';
import { GraphController } from './http/controller.js';
import { WorkQueue } from './worker/work-queue.js';
import { ListingsCapture } from './worker/listings-capture.js';
import { ListingsSource } from './worker/listings-source.js';
import { GraphWorker } from './worker/worker.js';

@Module({
  imports: [ActorAuthModule.forAudience('roommate:graph'),
    DatabaseModule.register()],
  controllers: [GraphController],
  providers: [WorkQueue, ListingsSource, ListingsCapture, GraphWorker],
})
export class AppModule {}
