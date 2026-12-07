import { RequireAccess } from '@roommate/service-runtime/nest-access';
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @RequireAccess('ServiceInfo', 'read')
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
