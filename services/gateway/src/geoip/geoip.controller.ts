import { Controller, Get, Header, Inject, Req } from '@nestjs/common';
import type { Request } from 'express';
import { GeoIpClient } from './geoip-client.js';

@Controller('geoip')
export class GeoIpController {
  constructor(@Inject(GeoIpClient) private readonly geoip: GeoIpClient) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async currentLocation(@Req() request: Request) {
    return { location: await this.geoip.locate(request) };
  }
}
