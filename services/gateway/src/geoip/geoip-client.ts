import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createClient } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-node';
import { GeoIpService, publicGeoIpAddress } from '@roommate-contracts/geoip';
import { internalUrl } from '@roommate/service-runtime/node';
import { createContextSigner } from '@roommate/service-runtime/request-context';
import type { IncomingMessage } from 'node:http';
import proxyAddr from 'proxy-addr';

@Injectable()
export class GeoIpClient {
  private readonly signer = createContextSigner('gateway');
  private readonly trustProxy = proxyAddr.compile(
    (process.env.GEOIP_TRUSTED_PROXIES ?? '').split(',').map(value => value.trim()).filter(Boolean),
  );
  private readonly client = createClient(GeoIpService, createConnectTransport({
    baseUrl: internalUrl(process.env.GEOIP_RPC_URL || 'http://127.0.0.1:3023', 'GEOIP_RPC_URL'),
    httpVersion: '1.1', useBinaryFormat: true,
  }));

  async locate(request: IncomingMessage) {
    const peer = proxyAddr(request, this.trustProxy);
    const address = publicGeoIpAddress(peer);
    if (!address || this.trustProxy(address, 0)) return null;
    try {
      const { location } = await this.client.lookup({ address }, {
        timeoutMs: 4000, headers: { authorization: 'Bearer ' + await this.signer.service('geoip') },
      });
      return location
        ? { countryCode: location.countryCode, region: location.region ?? null, city: location.city ?? null }
        : null;
    } catch {
      throw new ServiceUnavailableException('GeoIP service unavailable.');
    }
  }
}
