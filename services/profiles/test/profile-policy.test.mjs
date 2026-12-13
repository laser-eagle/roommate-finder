import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Code, createContextValues } from '@connectrpc/connect';
import { ProfilesService } from '@roommate-contracts/profiles';
import { authorizationFixture } from '../../authorization/test/fixture.mjs';
import { loadResourcePolicy } from '../../authorization/dist/policy.js';
import { profileAccessInterceptor, profileGrants } from '../dist/personal-profile/profile-policy.js';

const source = readFileSync(new URL('../../authorization/src/policies/profiles.policy.yaml', import.meta.url), 'utf8');
const owner = randomUUID();
async function dispatch(t, sourceOverride) {
  const profile = randomUUID();
  const foreign = randomUUID();
  const policy = loadResourcePolicy(sourceOverride ?? source, { PersonalProfile: ['readName','updateName','provision'] });
  const pdp = await authorizationFixture(['accounts','gateway','profiles'], (subject, request) =>
    policy.allows(subject, request.resource, request.action, request.target, async (from, type, to) =>
      from === 'Profile/' + profile && type === 'owned_by' && to === 'Account/' + owner));
  t.after(() => pdp.close());
  const invoke = profileAccessInterceptor(pdp.env('profiles'), async id => id === owner ? profile : foreign)(async req => req.contextValues.get(profileGrants));
  const signer = pdp.signer;
  const call = (method, token, ownerId = owner) => invoke({
    service: ProfilesService, method: ProfilesService.method[method], stream: false, message: { accountUuid: ownerId },
    header: new Headers(token ? { authorization: 'Bearer ' + token } : {}), contextValues: createContextValues(),
  });
  return {invoke: call, signer};
}

test('only the Accounts service can provision profiles, and user edits require the owner', async t => {
  const {invoke, signer} = await dispatch(t);
  const service = await signer('accounts').service('profiles');
  const user = await signer('gateway').actor('profiles', owner);
  assert.deepEqual(await invoke('ensurePersonalProfile', service), []);
  assert.deepEqual(await invoke('getPersonalProfileName', user), ['profile.updateFullName']);
  await invoke('updatePersonalProfileName', user);
  await assert.rejects(invoke('ensurePersonalProfile', user), { code: Code.PermissionDenied });
  await assert.rejects(invoke('ensurePersonalProfile', await signer('gateway').service('profiles')), { code: Code.PermissionDenied });
  await assert.rejects(invoke('updatePersonalProfileName', service), { code: Code.PermissionDenied });
  await assert.rejects(invoke('updatePersonalProfileName', user, randomUUID()), { code: Code.PermissionDenied });
  await assert.rejects(invoke('getPersonalProfileName'), { code: Code.Unauthenticated });
});

test('removing the edit action from the allow rule removes both access and the advertised grant', async t => {
  const {invoke, signer} = await dispatch(t, source.replace('actions: [readName, updateName]', 'actions: [readName]'));
  const user = await signer('gateway').actor('profiles', owner);
  assert.deepEqual(await invoke('getPersonalProfileName', user), []);
  await assert.rejects(invoke('updatePersonalProfileName', user), { code: Code.PermissionDenied });
});
