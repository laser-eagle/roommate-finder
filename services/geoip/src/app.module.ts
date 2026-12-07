import { Controller, Get, Module } from '@nestjs/common';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
import { GeoIpService } from './geoip.service.js';
@Controller()
class HealthController {
  @Get()
  @RequireAccess('ServiceInfo', 'read')
  health() { return { status: 'ok' }; }
}

@Module({
  imports: [ActorAuthModule.forAudience('roommate:geoip')],
  controllers: [HealthController],
  providers: [GeoIpService],
})
export class AppModule {}
