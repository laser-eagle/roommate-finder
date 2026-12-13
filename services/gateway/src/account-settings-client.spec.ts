import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { createContextVerifier } from '@roommate/service-runtime/request-context';
import { afterEach, expect, it, vi } from 'vitest';
import { AccountSettingsClient } from './account-settings-client.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('sends the actor as a bearer token and preserves the operation payload and target path', async () => {
  const keys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  vi.stubEnv('SERVICE_CONTEXT_PRIVATE_KEY', keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
  vi.stubEnv('ACCOUNTS_HTTP_URL', 'http://localhost:3104');
  const verify = createContextVerifier('accounts', { SERVICE_CONTEXT_PUBLIC_KEYS: JSON.stringify({ gateway: keys.publicKey.export({ type: 'spki', format: 'pem' }).toString() }) });
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  const client = new AccountSettingsClient();
  const actor = randomUUID();
  const emailUuid = randomUUID();
  await client.request('POST', 'emails', actor, { email: 'new@example.test' });
  await client.request('PUT', `emails/${emailUuid}/primary`, actor);
  for (const [, init] of fetch.mock.calls) {
    const headers = new Headers(init?.headers);
    expect([...headers.keys()].sort()).toEqual(['authorization', 'content-type']);
    const bearer = headers.get('authorization')!;
    expect(bearer.startsWith('Bearer ')).toBe(true);
    expect(await verify(bearer)).toEqual({ actor, origin: 'gateway', caller: 'gateway', audience: 'accounts' });
  }
  expect(fetch.mock.calls[0][1]?.body).toBe(JSON.stringify({ email: 'new@example.test' }));
  expect(fetch.mock.calls[1][0]).toBe(`http://localhost:3104/internal/account-settings/emails/${emailUuid}/primary`);
  expect(fetch.mock.calls[1][1]?.body).toBeUndefined();
});
