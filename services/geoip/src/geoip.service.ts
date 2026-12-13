import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Code, ConnectError } from '@connectrpc/connect';
import { publicGeoIpAddress } from '@roommate-contracts/geoip';
import { fileURLToPath } from 'node:url';
import { open, type CityResponse, type Reader } from 'maxmind';

@Injectable()
export class GeoIpService implements OnModuleInit {
  private reader?: Reader<CityResponse>;

  async onModuleInit() {
    const path = process.env.GEOIP_DATABASE_PATH || fileURLToPath(new URL('../data/dbip-city.mmdb', import.meta.url));
    try {
      this.reader = await open<CityResponse>(path);
    } catch {
      Logger.warn('Check GEOIP_DATABASE_PATH and restart GeoIP. The database could not be opened.', 'GeoIpService');
    }
  }

  locate(address: string) {
    const ip = publicGeoIpAddress(address);
    if (!ip) return undefined;
    if (!this.reader) throw new ConnectError('GeoIP database unavailable.', Code.Unavailable);

    let record: CityResponse | null;
    try {
      record = this.reader.get(ip);
    } catch {
      throw new ConnectError('GeoIP database unavailable.', Code.Unavailable);
    }
    const countryCode = record?.country?.iso_code;
    if (!countryCode || countryCode === 'ZZ' || !/^[A-Z]{2}$/.test(countryCode)) return undefined;
    return {
      countryCode,
      region: record?.subdivisions?.[0]?.names?.en || undefined,
      city: record?.city?.names?.en || undefined,
    };
  }
}
