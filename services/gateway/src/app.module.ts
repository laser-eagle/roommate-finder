import {RegistrationController} from './registration.controller.js';
import {AccountsRegistration} from './accounts-registration.js';
import {GoogleSignup} from './google-signup.js';
import {BrowserAuthController} from './browser-auth.controller.js';
import { AccountController } from './account.controller.js';
import { ProfileController } from './profile.controller.js';
import {BrowserSessions} from './browser-sessions.js';
import { ProfileSettingsClient } from './profile-settings-client.js';
import { AccountSettingsClient } from './account-settings-client.js';
import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { traceGatewayRequest } from './request-trace.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { GeoIpController } from './geoip/geoip.controller.js';
import { GeoIpClient } from './geoip/geoip-client.js';

@Module({
  imports: [],
  controllers: [AppController, RegistrationController, BrowserAuthController, AccountController, ProfileController, GeoIpController],
  providers: [AppService, AccountsRegistration, GoogleSignup, BrowserSessions, AccountSettingsClient, ProfileSettingsClient, GeoIpClient],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(traceGatewayRequest).forRoutes('{*path}');
  }
}
