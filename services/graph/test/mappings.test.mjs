import assert from 'node:assert/strict';
import test from 'node:test';
import { byKind, fields, project, relationshipTypes, resourceKinds } from '../dist/persistence/mappings.js';

test('the graph contains Account, Profile and both ownership directions', () => {
  assert.deepEqual(resourceKinds, ['Account', 'Profile']);
  assert.deepEqual(relationshipTypes, ['owns', 'owned_by']);
  const profile = byKind.get('Profile');
  assert.deepEqual(fields(profile), ['uuid', 'account_uuid']);
  assert.deepEqual(project(profile, { uuid: 'p', account_uuid: 'a', full_name: 'private' }), {
    present: true, node: true, link: { type: 'owns', from: 'Account/a', to: 'Profile/p' },
  });
  assert.equal(profile.edge.inverse, 'owned_by');
});

test('missing records and soft-deleted accounts leave the projection', () => {
  assert.equal(project(byKind.get('Profile')).present, false);
  assert.equal(project(byKind.get('Account'), { status: 'deleted' }).present, false);
  assert.deepEqual(project(byKind.get('Account'), { status: 'active' }), { present: true, node: true });
});
