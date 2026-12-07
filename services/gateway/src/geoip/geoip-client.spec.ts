import { generateKeyPairSync } from 'node:crypto';
import { createServer, IncomingMessage } from 'node:http';
import { Socket, type AddressInfo } from 'node:net';
import { Code, ConnectError } from '@connectrpc/connect';
import { connectNodeAdapter } from '@connectrpc/connect-node';
import { GeoIpService } from '@roommate-contracts/geoip';
import { createContextVerifier } from '@roommate/service-runtime/request-context';
import { afterEach, expect, it, vi } from 'vitest';
import { GeoIpClient } from './geoip-client.js';

function request(peer: string, forwarded?: string) {
  const socket = new Socket();
  Object.defineProperty(socket, 'remoteAddress', { value: peer });
  const message = new IncomingMessage(socket);
  if (forwarded) message.headers['x-forwarded-for'] = forwarded;
  return message;
}

afterEach(() => vi.unstubAllEnvs());

it('sends the observed public address with a Gateway service identity and preserves the HTTP result', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  vi.stubEnv('SERVICE_CONTEXT_PRIVATE_KEY', privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
  const verify = createContextVerifier('geoip', { SERVICE_CONTEXT_PUBLIC_KEYS: JSON.stringify({
    gateway: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  }) });
  const resolve = vi.fn<(address: string) => { location?: { countryCode: string } }>()
    .mockReturnValueOnce({ location: { countryCode: 'CA' } }).mockReturnValueOnce({})
    .mockImplementationOnce(() => { throw new ConnectError('Unavailable', Code.Unavailable); });
  const server = createServer(connectNodeAdapter({
    routes: router => router.service(GeoIpService, {
      async lookup({ address }, context) {
        const identity = await verify(context.requestHeader.get('authorization'));
        expect(identity).toMatchObject({ caller: 'gateway', audience: 'geoip', actor: null });
        return resolve(address);
      },
    }),
  }));
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  try {
    vi.stubEnv('GEOIP_RPC_URL', 'http://127.0.0.1:' + (server.address() as AddressInfo).port);
    vi.stubEnv('GEOIP_TRUSTED_PROXIES', 'loopback,10.1.0.0/24');
    const client = new GeoIpClient();
    expect(await client.locate(request('127.0.0.1', '9.9.9.9, 2001:4860:4860::8888, 10.1.0.4')))
      .toEqual({ countryCode: 'CA', region: null, city: null });
    expect(await client.locate(request('::ffff:8.8.8.8', '9.9.9.9'))).toBeNull();
    expect(await client.locate(request('127.0.0.1'))).toBeNull();
    await expect(client.locate(request('8.8.4.4'))).rejects.toMatchObject({ status: 503 });
    expect(resolve.mock.calls.flat()).toEqual(['2001:4860:4860::8888', '8.8.8.8', '8.8.4.4']);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
  }
});
