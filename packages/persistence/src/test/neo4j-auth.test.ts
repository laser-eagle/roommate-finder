import assert from 'node:assert/strict';
import test from 'node:test';
import { graphAuth, graphConnectionVariables } from '../runtime/neo4j-auth.js';
import { applySchemaPlans } from '../schema/cli.js';
import type { SchemaPlan } from '../schema/types.js';

test('password-free graph connections require an explicit setting for each connection type', () => {
  const env = { NEO4J_URL: 'bolt://neo4j.db.local:7687', NEO4J_RUNTIME_URL: 'bolt://neo4j.db.local:7687' };
  assert.throws(() => graphAuth(env), /NEO4J_USER, NEO4J_PASSWORD/);
  assert.equal(graphAuth({ ...env, NEO4J_AUTH: 'none' }), undefined);
  assert.throws(() => graphAuth({ ...env, NEO4J_AUTH: 'none' }, true), /NEO4J_RUNTIME_USER/);
  assert.equal(graphAuth({ ...env, NEO4J_RUNTIME_AUTH: 'none' }, true), undefined);
  assert.throws(() => graphAuth({ NEO4J_AUTH: 'none' }), /NEO4J_URL/);
});

test('authenticated graph connections retain their existing credentials', () => {
  assert.deepEqual(graphAuth({ NEO4J_URL: 'bolt://example:7687', NEO4J_USER: 'user', NEO4J_PASSWORD: 'password' }),
    { scheme: 'basic', principal: 'user', credentials: 'password' });
  assert.deepEqual(graphConnectionVariables({ NEO4J_AUTH: 'invalid' }), ['NEO4J_URL', 'NEO4J_USER', 'NEO4J_PASSWORD']);
});

test('schema preflight and graph driver accept explicit no-auth without credentials', async () => {
  // An empty schema exercises connection configuration without connecting to a database.
  const plan = { store: 'neo4j', service: 'test', source: '', config: {} } as SchemaPlan;
  await applySchemaPlans([plan], 'ensure', { NEO4J_URL: 'bolt://127.0.0.1:1', NEO4J_AUTH: 'none' });
  await assert.rejects(applySchemaPlans([plan], 'ensure', { NEO4J_URL: 'bolt://127.0.0.1:1' }), /NEO4J_USER, NEO4J_PASSWORD/);
});
