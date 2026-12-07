import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import neo4j from 'neo4j-driver';
import { NestFactory } from '@nestjs/core';
import { loadManifest, initializePostgres, createPostgresSource } from '@roommate/persistence/schema';
import { authorizationFixture } from '../../authorization/test/fixture.mjs';
import { createDataSource } from '../dist/persistence/postgresql/data-source.js';
import { prepareGraphRuntime } from '../../../packages/persistence/dist/dev/graph-runtime.js';

export async function fixture(t) {
  const project = 'graph-it-' + randomUUID();
  const password = randomBytes(24).toString('hex');
  const env = { ...process.env, GRAPH_TEST_PASSWORD: password };
  const compose = (...args) => execFileSync('docker', ['compose', '-p', project, '-f',
    fileURLToPath(new URL('compose.yaml', import.meta.url)), ...args], { env, encoding: 'utf8', timeout: 85000 });
  const cleanup = [() => compose('down', '--volumes', '--timeout', '2')];
  t.after(async () => {
    const failures = [];
    for (const close of cleanup.reverse()) { try { await close(); } catch (error) { failures.push(error); } }
    if (failures.length) throw new AggregateError(failures, 'Graph fixture cleanup failed');
  });
  compose('up', '-d', '--wait', '--wait-timeout', '70');
  const address = (service, port) => compose('port', service, String(port)).trim();
  const adminSql = 'postgresql://postgres:' + password + '@' + address('sql',5432) + '/postgres';
  const db = createDataSource(adminSql);
  await db.initialize();
  cleanup.push(() => db.destroy());
  for (const name of ['accounts','profiles']) {
    const owner = await loadManifest(new URL('../../' + name + '/dist/persistence/', import.meta.url), name);
    const plan = owner.plans.find(p => p.store === 'postgresql');
    const source = await createPostgresSource(plan, adminSql);
    await source.initialize();
    try { await initializePostgres(source, plan); } finally { await source.destroy(); }
  }

  const neo = 'bolt://' + address('neo',7687);
  process.env.AUTHORIZATION_NEO4J_URL = neo;
  delete process.env.AUTHORIZATION_NEO4J_USER;
  delete process.env.AUTHORIZATION_NEO4J_PASSWORD;
  const pdp = await authorizationFixture(['gateway', 'graph', 'profiles']);
  cleanup.push(() => pdp.close());
  const signer = pdp.signer('gateway');
  const graph = neo4j.driver(neo);
  cleanup.push(() => graph.close());
  Object.assign(process.env, pdp.env('graph'), { GRAPH_WORKERS: '3' });

  async function initialize() {
    execFileSync(process.execPath, [fileURLToPath(new URL('../dist/persistence/initialize.js', import.meta.url)), 'init'],
      { env: { ...process.env, POSTGRES_URL: adminSql, NEO4J_URL: neo, NEO4J_AUTH: 'none' }, timeout: 22000 });
    const { plans } = await loadManifest(new URL('../dist/persistence/', import.meta.url), 'graph');
    const directory = await mkdtemp(join(tmpdir(),'roommate-graph-it-'));
    const settings = join(directory,'graph-database.env');
    cleanup.push(async () => { await rm(settings, { force: true }); await rmdir(directory); });
    await prepareGraphRuntime(plans.find(p => p.store === 'postgresql'), {
      POSTGRES_URL: adminSql, NEO4J_URL: neo,
    }, directory);
    Object.assign(process.env, parseEnv(await readFile(settings, 'utf8')));
  }
  const running = [];
  async function start() {
    const { AppModule } = await import('../dist/app.module.js');
    const app = await NestFactory.create(AppModule, { logger:false, abortOnError:false });
    running.push(app);
    await app.listen(0, '127.0.0.1');
    return app;
  }
  async function stop(instance) {
    for (const app of instance ? [instance] : [...running]) {
      await app.close();
      running.splice(running.indexOf(app), 1);
    }
  }
  cleanup.push(stop);
  async function request(path, token) {
    return fetch(await running.at(-1).getUrl() + path, { headers: token ? { authorization:'Bearer ' + token } : {} });
  }
  async function profileClient() {
    const graphSql = process.env.POSTGRES_RUNTIME_URL;
    Object.assign(process.env, pdp.env('profiles'), { POSTGRES_RUNTIME_URL: adminSql });
    const { AppModule } = await import('../../profiles/dist/app.module.js');
    const { configureProfilesRpc } = await import('../../profiles/dist/profiles-rpc.js');
    const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    cleanup.push(() => app.close());
    configureProfilesRpc(app);
    await app.listen(0, '127.0.0.1');
    Object.assign(process.env, pdp.env('graph'), { POSTGRES_RUNTIME_URL: graphSql });
    const url = await app.getUrl();
    return async (actor, accountUuid, fullName) => fetch(url + '/roommate.v1.ProfilesService/UpdatePersonalProfileName', {
      method: 'POST', headers: { 'content-type': 'application/json',
        authorization: 'Bearer ' + await signer.actor('profiles', actor) },
      body: JSON.stringify({ accountUuid, fullName }),
    });
  }
  return { db, graph, start, stop, initialize, signer, request, profileClient };
}

export async function eventually(read, expected, description) {
  let value;
  for (let i = 0; i < 100; i++) {
    value = await read();
    if (expected(value)) return value;
    await delay(150);
  }
  throw Error(description + ' timed out. Last observation ' + JSON.stringify(value));
}
