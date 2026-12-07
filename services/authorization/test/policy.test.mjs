import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadResourcePolicy } from '../dist/policy.js';
import { loadPolicyBundle } from '../dist/policy-bundle.js';

const catalog = { Example: ['read', 'edit'], Second: ['view'] };
const principal = { caller: 'gateway', origin: 'gateway', actor: '42', audience: 'example-service' };
const service = { caller: 'worker', origin: 'worker', actor: null, audience: 'example-service' };
const owner = 'caller.service == "gateway" && origin.service == "gateway" && audience.service == "example-service" && target.kind == "Example" && actor.uuid == target.account_uuid && target.active';
const rule = (expr, changes = {}) => ({
  actions: ['read', 'edit'], roles: ['user'], effect: 'EFFECT_ALLOW',
  condition: { match: { expr } }, ...changes,
});
const doc = (resource, rules) => JSON.stringify({
  apiVersion: 'roommate/v1', resource, version: 'default', rules,
});
const load = (...rules) => loadResourcePolicy(doc('Example', rules), catalog);

test('conditions compare verified identity, record attributes and API bindings', async () => {
  const policy = load(rule(owner));
  const attrs = { account_uuid: '42', active: true };
  assert.equal(await policy.allows(principal, 'Example', 'edit', attrs), true);
  for (const mismatch of [{ caller: 'accounts' }, { origin: 'accounts' }, { audience: 'bad' }, { actor: null }, { actor: '43' }]) {
    assert.equal(await policy.allows({ ...principal, ...mismatch }, 'Example', 'edit', attrs), false);
  }
  assert.equal(await policy.allows(principal, 'Example', 'edit', { account_uuid: '42' }), false);
  assert.equal(await load().allows(principal, 'Example', 'edit', attrs), false);
});

test('CASL denies override allows in either document order', async () => {
  const allow = rule(owner);
  const deny = rule('target.revoked', { effect: 'EFFECT_DENY', actions: ['edit'] });
  for (const rules of [[deny, allow], [allow, deny]]) {
    const policy = load(...rules);
    const attrs = { account_uuid: '42', active: true, revoked: true };
    assert.equal(await policy.allows(principal, 'Example', 'read', attrs), true);
    assert.equal(await policy.allows(principal, 'Example', 'edit', attrs), false);
    assert.equal(await policy.allows(principal, 'Example', 'edit', { ...attrs, revoked: false }), true);
    assert.equal(await policy.allows(principal, 'Example', 'edit', { account_uuid: '42', active: true }), false);
  }
});

test('missing, non-boolean and mistyped attributes fail closed under negation and disjunction', async () => {
  for (const expr of ['target.missing != null', '!(target.missing == true)', 'target.missing || true', 'target.text', 'target.text != false']) {
    assert.equal(await load(rule(expr)).allows(principal, 'Example', 'read', { text: 'yes' }), false, expr);
  }
  assert.equal(await load(rule('!(target.active == false) || actor.uuid == "0"')).allows(principal, 'Example', 'edit', { active: true }), true);
});

test('compiler rejects unsupported forms, versions, effects and documents', async () => {
  for (const expr of ['P.id', 'R.attr.ownerId', 'request.principal.attr.actor', 'request.resource.attr.ownerId',
    'actor.uuid.toString()', 'target["account_uuid"]', 'target.constructor',
    'actor.secret', 'target?.account_uuid', 'context.actor.uuid', 'context.target.account_uuid',
    'context.accounts.registration_uuid', '42', 'true === true', 'actor.uuid + 1', 'target.x; true']) {
    assert.throws(() => load(rule(expr)), undefined, expr);
  }
  assert.throws(() => load(rule('true', { actions: ['noSuchAction'] })));
  assert.throws(() => load(rule('true', { roles: ['anonymous'] })));
  assert.throws(() => load(rule('true', { actionss: ['read'] })));
  assert.throws(() => loadResourcePolicy(doc('Unknown', []), catalog));
  assert.throws(() => loadResourcePolicy(doc('Example', []).replace('"default"', '"future"'), catalog));
  assert.throws(() => loadResourcePolicy(doc('Example', []) + '\n---\n' + doc('Example', []), catalog));
});

test('a role is derived from the signed context and wildcard actions stay in their resource catalog', async () => {
  const all = rule('caller.service == "worker" && actor.uuid == null', { actions: ['*'], roles: ['service'] });
  const read = { actions: ['view'], roles: ['*'], effect: 'EFFECT_ALLOW' };
  const policy = loadResourcePolicy(doc('Example', [all]) + '\n---\n' + doc('Second', [read]), catalog);
  assert.equal(await policy.allows(service, 'Example', 'read'), true);
  assert.equal(await policy.allows(principal, 'Example', 'read'), false);
  assert.equal(await policy.allows(service, 'Example', 'newAction'), false);
  assert.equal(await policy.allows(service, 'Unknown', 'read'), false);
  assert.equal(await policy.allows(service, 'Second', 'view'), true);
  assert.equal(await policy.allows(principal, 'Second', 'view'), true);
  assert.equal(await policy.allows({ ...principal, actor: undefined }, 'Second', 'view'), false);
});

test('ordering comparisons require finite numeric operands', async () => {
  const policy = load(rule('target.score >= 2 && target.score < 5 && target.score <= 4 && target.score > 1'));
  for (const score of [2, 3, 4]) assert.equal(await policy.allows(principal, 'Example', 'read', { score }), true);
  for (const score of [1, 5, '3', null, NaN, Infinity]) assert.equal(await policy.allows(principal, 'Example', 'read', { score }), false);
});

test('a supplied bundle selects the service, action and directed graph relationship', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'authorization-policies-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const write = (file, content) => writeFile(join(dir, file + '.policy.yaml'), content);
  await write('catalog', JSON.stringify({
    default: ['empty'], services: { households: ['members'] },
    policies: { empty: { Example: ['read'] }, members: { Household: ['visit'] } },
  }));
  await write('empty', doc('Example', []));
  await write('members', doc('Household', [{
    actions: ['visit'], roles: ['user'], effect: 'EFFECT_ALLOW', condition: { relationship: {
      from: { kind: 'Account', id: 'actor.uuid' }, type: 'member_of', to: { kind: 'Household', id: 'target.uuid' },
    } },
  }]));
  const policy = loadPolicyBundle(dir);
  const user = { ...principal, audience: 'households', actor: randomUUID() };
  const target = { uuid: randomUUID() };
  const lookup = async (from, type, to) =>
    from === 'Account/' + user.actor && type === 'member_of' && to === 'Household/' + target.uuid;
  assert.equal(await policy(user.audience).allows(user, 'Household', 'visit', target, lookup), true);
  assert.equal(await policy('elsewhere').allows(user, 'Household', 'visit', target, lookup), false);
});
