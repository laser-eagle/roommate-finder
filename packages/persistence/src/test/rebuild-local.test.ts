import assert from 'node:assert/strict';
import test from 'node:test';
import { rebuildLocalDatabases } from '../dev/rebuild-local.js';

const project = 'roommate_finder';
const compose = ['compose', '--project-name', project];
const legacyPostgres = 'roommate-finder-dev-postgresql_postgresql-data';
const volumes = {
  'postgresql-data': { name: legacyPostgres, external: true },
  'mongodb-data': { name: 'roommate_finder_mongodb-data' },
  'mongodb-config': { name: 'roommate_finder_mongodb-config' },
  'neo4j-data': { name: 'roommate_finder_neo4j-data' },
  'neo4j-logs': { name: 'roommate_finder_neo4j-logs' },
};

function fakeDocker({ owner = 'roommate-finder-dev-postgresql', attached = 'postgres-container' } = {}) {
  const changes: string[][] = [];
  const docker = (args: string[]) => {
    if (args[0] === 'volume' && args[1] === 'ls') return `${legacyPostgres}\nother-project-data\n`;
    if (args[0] === 'volume' && args[1] === 'inspect') {
      assert.deepEqual(args.slice(2), [legacyPostgres]);
      return JSON.stringify([{
        Name: legacyPostgres,
        Driver: 'local',
        Labels: { 'com.docker.compose.project': owner, 'com.docker.compose.volume': 'postgresql-data' },
      }]);
    }
    if (args[0] === 'compose' && args.includes('ps')) return 'postgres-container\n';
    if (args[0] === 'ps') return attached;
    changes.push(args);
    return '';
  };
  return { docker, changes };
}

test('local rebuild replaces only database storage and recreates external volumes', () => {
  const { docker, changes } = fakeDocker();
  rebuildLocalDatabases(docker, compose, project, volumes);
  assert.deepEqual(changes, [
    [...compose, 'rm', '--stop', '--force', 'adminer', 'mongo-express', 'postgresql', 'mongodb', 'neo4j'],
    ['volume', 'rm', legacyPostgres],
    ['volume', 'create', '--label', `com.docker.compose.project=${project}`,
      '--label', 'com.docker.compose.volume=postgresql-data', legacyPostgres],
  ]);
});

test('local rebuild checks ownership and attachments before removing containers', () => {
  const unrelated = fakeDocker({ owner: 'goldleaf' });
  assert.throws(() => rebuildLocalDatabases(unrelated.docker, compose, project, volumes), /does not belong/);
  assert.deepEqual(unrelated.changes, []);

  const shared = fakeDocker({ attached: 'postgres-container\nmailpit-container' });
  assert.throws(() => rebuildLocalDatabases(shared.docker, compose, project, volumes), /outside the local database services/);
  assert.deepEqual(shared.changes, []);
});
