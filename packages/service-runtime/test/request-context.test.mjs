import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import test from 'node:test';
import { SignJWT } from 'jose';
import { createContextSigner, createContextVerifier, verifiedTraceId } from '../dist/request-context.js';
import { newTraceId, withRequestTrace } from '../dist/request-trace.js';

const keys = Object.fromEntries(['gateway', 'accounts', 'profiles', 'listings'].map(service =>
  [service, generateKeyPairSync('ec', { namedCurve: 'P-256' })]));
const publicKeys = JSON.stringify(Object.fromEntries(Object.entries(keys).map(([service, pair]) =>
  [service, pair.publicKey.export({ type: 'spki', format: 'pem' }).toString()])));
const verifier = service => createContextVerifier(service, { SERVICE_CONTEXT_PUBLIC_KEYS: publicKeys });
const signer = service => createContextSigner(service, {
  SERVICE_CONTEXT_PRIVATE_KEY: keys[service].privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
});
const uuid = randomUUID();
const bearer = token => 'Bearer ' + token;
const accounts = verifier('accounts'), profiles = verifier('profiles'), listings = verifier('listings');

test('concurrent requests retain distinct root trace IDs across signed delegations', async () => {
  const ids = [newTraceId(), newTraceId()];
  const results = await Promise.all(ids.map(id => withRequestTrace(id, async () => {
    const first = await accounts(bearer(await signer('gateway').service('accounts')));
    const child = await profiles(bearer(await signer('accounts').delegate('profiles', first)));
    return verifiedTraceId(child);
  })));
  assert.notEqual(ids[0], ids[1]);
  assert.deepEqual(results, ids);
});

test('identifies the calling service for service-only calls', async () => {
  const token = await signer('accounts').service('profiles');
  assert.deepEqual(await profiles(bearer(token)), { origin: 'accounts', caller: 'accounts', actor: null, audience: 'profiles' });
  await assert.rejects(accounts(bearer(token)));
});

test('retains the Gateway identity and records the immediate caller across two delegations', async () => {
  const first = await accounts(bearer(await signer('gateway').actor('accounts', uuid)));
  const next = await profiles(bearer(await signer('accounts').delegate('profiles', first)));
  assert.deepEqual(next, { origin: 'gateway', caller: 'accounts', actor: uuid, audience: 'profiles' });
  const third = await listings(bearer(await signer('profiles').delegate('listings', next)));
  assert.deepEqual(third, { origin: 'gateway', caller: 'profiles', actor: uuid, audience: 'listings' });
  assert.throws(() => signer('profiles').delegate('listings', first));
  assert.throws(() => signer('accounts').delegate('profiles', { ...first }));
});

test('verifies the origin and every recipient in a delegated proof', async () => {
  const now = Math.floor(Date.now() / 1000);
  const forAccounts = await signer('gateway').actor('accounts', uuid);
  const claims = { aud: 'profiles', iss: 'listings', iat: now, exp: now + 60 };
  const header = { kid: 'listings', alg: 'ES256', typ: 'roommate-context+jwt' };
  const sign = (payload, key = keys.listings.privateKey) => new SignJWT({ ...claims, ...payload }).setProtectedHeader(header).sign(key);
  assert.throws(() => signer('listings').actor('profiles', uuid));
  for (const invalid of [
    await sign({ sub: uuid }), await sign({ parent: forAccounts }),
    await sign({ iss: 'gateway', sub: uuid }), await sign({}, keys.accounts.privateKey),
    await sign({ aud: ['accounts', 'profiles'] }), await sign({ exp: now - 1 }), await sign({ exp: now + 1000 }),
    await sign({ iat: now + 30, exp: now + 80 }),
  ]) await assert.rejects(profiles(bearer(invalid)));
  for (const missing of [undefined, '', 'Bearer invalid', forAccounts]) await assert.rejects(profiles(missing));
});
test('preserves a signed-out Gateway origin through a service delegation', async () => {
  const registration = await accounts(bearer(await signer('gateway').service('accounts')));
  const provisioning = await profiles(bearer(await signer('accounts').delegate('profiles', registration)));
  assert.deepEqual(provisioning, { caller: 'accounts', actor: null, origin: 'gateway', audience: 'profiles' });
});

test('rejects an outer token that extends a delegated credential', async () => {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'ES256', typ: 'roommate-context+jwt' };
  const parent = await new SignJWT({ sub: uuid }).setProtectedHeader({ ...header, kid: 'gateway' })
    .setIssuer('gateway').setAudience('accounts').setIssuedAt(now).setExpirationTime(now + 15)
    .sign(keys.gateway.privateKey);
  const child = await new SignJWT({ parent }).setProtectedHeader({ ...header, kid: 'accounts' })
    .setIssuer('accounts').setAudience('profiles').setIssuedAt(now).setExpirationTime(now + 60)
    .sign(keys.accounts.privateKey);
  await assert.rejects(profiles(bearer(child)));
});
test('requires distinct P-256 public keys in the trusted issuer registry', () => {
  const sharedKey = keys.accounts.publicKey.export({ type: 'spki', format: 'pem' }).toString();
  assert.throws(() => createContextVerifier('accounts', { SERVICE_CONTEXT_PUBLIC_KEYS: JSON.stringify({
    gateway: sharedKey, profiles: sharedKey,
  }) }));
  const privatePem = keys.accounts.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  assert.throws(() => createContextVerifier('accounts', { SERVICE_CONTEXT_PUBLIC_KEYS: JSON.stringify({ gateway: privatePem }) }));
});
