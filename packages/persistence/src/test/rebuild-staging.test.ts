import assert from 'node:assert/strict';
import test from 'node:test';
import { rebuildStagingPostgres } from '../dev/rebuild-staging.js';
import { loadService } from '../dev/workspace.js';

test('staging rebuild requires an explicit PostgreSQL application database', async () => {
  const { plans } = await loadService('accounts');
  for (const target of [undefined, 'postgresql://localhost', 'postgresql://localhost/postgres',
    'postgresql://localhost/template0', 'postgresql://localhost/template1',
    'postgresql://localhost/staging/other', 'mongodb://localhost/staging']) {
    await assert.rejects(rebuildStagingPostgres(plans, target), /names the staging database/);
  }
});

test('staging rebuild requires schema plans before connecting', async () => {
  const { plans } = await loadService('analytics');
  const target = 'postgresql://127.0.0.1:1/staging';
  await assert.rejects(rebuildStagingPostgres([], target), /requires PostgreSQL schema plans/);
  await assert.rejects(rebuildStagingPostgres(plans.filter(plan => plan.store === 'mongodb'), target),
    /requires PostgreSQL schema plans/);
});
