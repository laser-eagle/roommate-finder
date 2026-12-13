import { Module, type DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type { ServiceAudience } from './request-context.js';
import { createRequestContextGuard } from './nest-actor.js';
import { ResourceAccessGuard } from './nest-access.js';
@Module({})
export class ActorAuthModule {
  static forAudience(audience: ServiceAudience): DynamicModule {
    return {
      module: ActorAuthModule,
      providers: [
        { provide: APP_GUARD, useClass: createRequestContextGuard(audience) },
        { provide: APP_GUARD, useValue: new ResourceAccessGuard() },
      ],
    };
  }
}
