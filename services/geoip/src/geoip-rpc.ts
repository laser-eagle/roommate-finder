import type { INestApplication } from '@nestjs/common';
import { connectNodeAdapter } from '@connectrpc/connect-node';
import { GeoIpService as GeoIpRpc } from '@roommate-contracts/geoip';
import { rpcAccess } from '@roommate/service-runtime/rpc-access';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { GeoIpService } from './geoip.service.js';

export function configureGeoIpRpc(app: INestApplication) {
  const geoip = app.get(GeoIpService);
  const handler = connectNodeAdapter({
    grpc: false, grpcWeb: false, connect: true, readMaxBytes: 2048, writeMaxBytes: 2048,
    interceptors: [rpcAccess('geoip', process.env, {
      serviceName: GeoIpRpc.typeName,
      bindings: { lookup: ['GeoIpLocation', 'lookup'] },
    })],
    routes: router => router.service(GeoIpRpc, {
      lookup: ({ address }) => ({ location: geoip.locate(address) }),
    }),
  });
  app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.startsWith('/' + GeoIpRpc.typeName + '/')) return handler(req, res);
    next();
  });
}
