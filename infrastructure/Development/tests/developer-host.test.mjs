import assert from 'node:assert/strict';
import test from 'node:test';
import { developerHostnames, missingDeveloperHosts, needsDeveloperHost } from '../configure-developer-host.mjs';

test('hosts setup handles aliases, comments, and repeated startup', () => {
  assert.equal(needsDeveloperHost('# admin.roommatefinder.local\n127.0.0.1 localhost\n'), true);
  assert.equal(needsDeveloperHost('127.0.0.1 localhost ADMIN.ROOMMATEFINDER.LOCAL # local\r\n'), false);
  assert.equal(needsDeveloperHost('127.0.0.1 admin.roommatefinder.local.attacker.example\n'), true);
});

test('conflicting local hostname mappings are never overwritten', () => {
  for (const entry of ['192.0.2.1 admin.roommatefinder.local', '::1 admin.roommatefinder.local',
    '127.0.0.1 admin.roommatefinder.local\n192.0.2.1 admin.roommatefinder.local']) {
    assert.throws(() => needsDeveloperHost(entry), /different hosts-file address/);
  }
});

test('database startup prepares all aliases and rejects conflicts before writing', () => {
  const existing = '127.0.0.1 admin.roommatefinder.local postgres.db.local\n';
  assert.deepEqual(missingDeveloperHosts(existing), ['adminer.db.local', 'mongo-express.db.local', 'mongo.db.local',
    'neo4j.db.local', 'neo4j-browser.db.local', 'docs.roommatefinder.local', 'roommatefinder.local']);
  assert.deepEqual(missingDeveloperHosts('127.0.0.1 ' + developerHostnames.join(' ')), []);
  assert.throws(() => missingDeveloperHosts(existing + '192.0.2.1 mongo.db.local\n'), /mongo.db.local/);
  for (const hostname of ['neo4j.db.local', 'neo4j-browser.db.local']) {
    assert.throws(() => missingDeveloperHosts(existing + `192.0.2.1 ${hostname}\n`), /different hosts-file address/);
  }
});
