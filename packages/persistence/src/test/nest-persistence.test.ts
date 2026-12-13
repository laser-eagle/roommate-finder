import { getDataSourceToken } from '@nestjs/typeorm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { loadService, repository, services } from '../dev/workspace.js';
import { postgresFixture } from './helpers.js';
import { serviceIdentities } from './service-identities.js';
import { mongoFixture } from './runtime-fixtures.js';

const variables = ['AUTHORIZATION_URL','SERVICE_CONTEXT_PRIVATE_KEY','SERVICE_CONTEXT_PUBLIC_KEYS','POSTGRES_RUNTIME_URL','MONGODB_RUNTIME_URL','NEO4J_RUNTIME_URL','NEO4J_RUNTIME_USER','NEO4J_RUNTIME_PASSWORD','NEO4J_RUNTIME_DATABASE'];
function environment(values = {}) {
  const before = Object.fromEntries(variables.map(name => [name, process.env[name]]));
  for (const name of variables) {
    if (values[name] === undefined) delete process.env[name]; else process.env[name] = values[name];
  }
  return () => {
    for (const name of variables) {
      if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name];
    }
  };
}
async function moduleFor(service) {
  return import(pathToFileURL(join(repository, 'services', service, 'dist/app.module.js')).href);
}

test('all storage-owning Nest modules require their databases before startup', { timeout:15000 }, async () => {
  const restore = environment();
  try {
    process.env.AUTHORIZATION_URL = 'http://127.0.0.1:1';
    let owners = 0;
    const all = await services();
    const identities = serviceIdentities(all);
    for (const service of all) {
      if (!(await loadService(service)).plans.length) continue;
      identities.activate(service);
      const { AppModule } = await moduleFor(service);
      await assert.rejects(NestFactory.createApplicationContext(AppModule, { logger:false, abortOnError:false }), new RegExp(`${service} runtime requires:`));
      owners++;
    }
    assert.equal(owners, 20);
  } finally { restore(); }
});

test('Nest HTTP startup connects PostgreSQL and MongoDB and shutdown closes injected repositories', { timeout:35000 }, async () => {
  const pg = await postgresFixture();
  let mongo;
  let authorization;
  const restore = environment();
  try {
    mongo = await mongoFixture();
    process.env.POSTGRES_RUNTIME_URL = pg.url;
    process.env.MONGODB_RUNTIME_URL = mongo.url;
    const names = ['authentication','accounts','messaging','profiles','privacy','user_requests'];
    const identities = serviceIdentities(['gateway', ...names]);
    identities.activate('accounts');
    authorization = await NestFactory.create((await moduleFor('authorization')).AppModule, { logger:false, abortOnError:false });
    await authorization.listen(0,'127.0.0.1');
    process.env.AUTHORIZATION_URL = await authorization.getUrl();
    const gateway = identities.signer('gateway');
    for (const service of names) {
      identities.activate(service);
      const { AppModule } = await moduleFor(service);
      const module = await import(pathToFileURL(join(repository, 'services', service, 'dist/persistence/database.module.js')).href);
      const app = await NestFactory.create(AppModule, { logger:false, abortOnError:false });
      const handle = service==='messaging' ? app.get(module.MessagingRepositories) : undefined;
      const source=service==='messaging' ? undefined : app.get(getDataSourceToken(service));
      let read;
      try {
        await app.listen(0, '127.0.0.1');
        const url = await app.getUrl();
        const response = await fetch(url, { headers: { authorization: 'Bearer ' + await gateway.service(service) } });
        if (service === 'accounts') {
          assert.equal(response.status, 404);
        } else {
          assert.equal((await fetch(url)).status, 401);
          assert.equal(response.status, 200);
          if (service === 'authentication') assert.equal(await response.text(), 'Hello World!');
          else assert.equal((await response.json()).service, service);
        }
        read = source ? () => source.getRepository(source.entityMetadatas[0].target).find({take:1}) : () => handle.mongodb.conversation.findMany();
        await read();
        if (source) assert.ok(source.entityMetadatas.every(entity=>entity.schema===(service === 'authentication' ? 'auth' : service))); else assert.equal(handle.service,service);
      } finally { await app.close(); }
      await assert.rejects(read(), /closed|not established|not connected/i);
    }
  } finally { await authorization?.close(); restore(); if (mongo) await mongo.close(); await pg.close(); }
});
