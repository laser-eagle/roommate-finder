import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAuthorizedContextVerifier, requestDecision } from '@roommate/service-runtime/decision-client';
import { checkAccess } from '../dist/decisions.js';
import { rpcAccess } from '@roommate/service-runtime/rpc-access';
import { authorizationFixture } from './fixture.mjs';

test('binds the decision to the original recipient and rejects identity fields in the body', async t => {
  const profile = randomUUID();
  const owner = randomUUID();
  const pdp = await authorizationFixture(['gateway', 'accounts', 'profiles'], (subject, request) =>
    checkAccess(subject, request, async (from, type, to) =>
      from === 'Profile/' + profile && type === 'owned_by' && to === 'Account/' + owner));
  t.after(() => pdp.close());
  const gateway = pdp.signer('gateway');
  const request = { resource: 'PersonalProfile', action: 'updateName', target: { uuid: profile } };
  const check = (token, body = request) => fetch(pdp.env('profiles').AUTHORIZATION_URL + '/internal/authorization/decisions', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await check(await gateway.actor('authorization', owner))).status, 401);
  for (const audience of ['accounts', 'profiles']) {
    const original = await gateway.actor(audience, owner);
    assert.equal((await check(original)).status, 401);
    const verify = createAuthorizedContextVerifier(audience, pdp.env(audience));
    const subject = await verify('Bearer ' + original);
    const token = await pdp.signer(audience).delegate('authorization', subject);
    assert.deepEqual(await (await check(token)).json(), { allowed: audience === 'profiles' });
    assert.equal((await check(token, { ...request, actor: owner })).status, 400);
    assert.equal(await requestDecision(subject, request.resource, 'unknown', request.target), false);
  }
});

test('an unavailable decision service blocks an RPC before invoking the handler', async () => {
  const pdp = await authorizationFixture(['gateway', 'profiles']);
  const token = await pdp.signer('gateway').actor('profiles', randomUUID());
  const gate = rpcAccess('profiles', pdp.env('profiles'), {
    serviceName: 'Test', bindings: { update: ['PersonalProfile', 'updateName'] },
  });
  await pdp.close();
  let calls = 0;
  const dispatch = gate(() => { calls++; });
  await assert.rejects(dispatch({
    stream: false, service: {typeName: 'Test'}, method: {localName: 'update'},
    header: new Headers({ authorization: 'Bearer ' + token }),
  }), error => error.code === 14 && error.message.includes('Authorization service unavailable'));
  assert.equal(calls, 0);
});

test('missing graph data denies and graph unavailability blocks a signed owner request', async t => {
  const { GraphReader } = await import('../dist/graph-reader.js');
  const actor = randomUUID(), profile = randomUUID();
  const rule = { resource: 'PersonalProfile', action: 'updateName', target: { uuid: profile } };
  const reader = new GraphReader();
  t.after(() => reader.onApplicationShutdown());
  t.mock.method(reader, 'hasRelationship', async () => { throw new Error('graph offline'); });
  const pdp = await authorizationFixture(['gateway', 'profiles'], (subject, request) =>
    checkAccess(subject, request, reader.hasRelationship));
  t.after(() => pdp.close());
  const verify = createAuthorizedContextVerifier('profiles', pdp.env('profiles'));
  const subject = await verify('Bearer ' + await pdp.signer('gateway').actor('profiles', actor));
  assert.equal(await requestDecision(subject, rule.resource, rule.action, { account_uuid: actor, owned_by: true }), false);
  await assert.rejects(requestDecision(subject, rule.resource, rule.action, rule.target),
    error => error.getStatus() === 503);
});
