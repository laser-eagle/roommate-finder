import { contained, loadManifest } from '../schema/catalog.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadService, repository } from '../dev/workspace.js';
import { graphStatements } from '../schema/neo4j.js';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('schema manifests enforce owner identity and contained paths', async () => {
  const owner = await loadService('accounts');
  assert.deepEqual(owner.plans.map(plan => plan.store), ['postgresql']);
  await assert.rejects(loadManifest(owner.plans[0].directory, 'profiles'), /Invalid service manifest/);
  assert.throws(()=>contained(repository,'../outside.ts'),/inside/);
});

test('graph schema statements remain inside their service namespace', async () => {
  for (const service of ['community','search']) {
    const plan = (await loadService(service)).plans.find(p=>p.store==='neo4j');
    assert.ok(graphStatements(plan.source,service).length >= 5);
  }
  assert.throws(()=>graphStatements('CREATE CONSTRAINT search_bad IF NOT EXISTS FOR (n:CommunityAccount) REQUIRE n.account_id IS UNIQUE;','search'),/namespace/);
  for (const type of ['owns', 'owned_by']) {
    const ddl = (owner: string) => `CREATE CONSTRAINT ${owner}_edge IF NOT EXISTS FOR ()-[r:${type}]-() REQUIRE r.source IS UNIQUE;`;
    assert.equal(graphStatements(ddl('graph'), 'graph')[0].label, type);
    assert.throws(() => graphStatements(ddl('search'), 'search'), /namespace/);
  }
  assert.throws(()=>graphStatements('MATCH (n) DETACH DELETE n;','search'),/Unsupported/);
  assert.equal((await loadService('gateway')).plans.length,0);
  assert.equal((await loadService('web')).plans.length,0);
});

test('missing multi-store configuration fails before opening any database connection', () => {
  const env:NodeJS.ProcessEnv = { ...process.env, POSTGRES_URL:'postgresql://127.0.0.1:1/unused' };
  delete env.MONGODB_URL;
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../../../services/organizations/dist/persistence/initialize.js',import.meta.url)), 'init'], { env, encoding:'utf8', timeout:5000, windowsHide:true });
  assert.equal(result.status,1);
  assert.match(result.stderr,/Missing connection configuration: MONGODB_URL/);
  assert.equal(result.stdout,'');
});
