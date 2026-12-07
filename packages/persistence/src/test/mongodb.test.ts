import { currentCollections } from '../schema/collections.js';
import { errorCode } from './errors.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, rm, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import { loadService, services } from '../dev/workspace.js';
import { initializeMongo } from '../schema/mongodb.js';

function sample(schema, key = '') {
  if (schema.enum) return schema.enum.find(v => v !== null);
  const type = Array.isArray(schema.bsonType) ? schema.bsonType[0] : schema.bsonType;
  if (type === 'object') return Object.fromEntries((schema.required || []).map(name => [name, sample(schema.properties[name], name)]));
  if (type === 'array') return Array.from({ length: schema.minItems || 0 }, () => sample(schema.items));
  if (['int','long','double','decimal'].includes(type)) return Math.max(1, schema.minimum || 0);
  if (type === 'bool') return true;
  if (type === 'date') return new Date(/end|expir|complet|finish/.test(key) ? '2026-11-20T12:00:00Z' : '2026-11-19T12:00:00Z');
  if (schema.pattern?.includes('[0-9a-f]')) return randomUUID();
  if (schema.pattern?.includes('[A-Z]')) return 'USD';
  if (schema.pattern?.includes('0-3')) return '12:00';
  if (schema.pattern?.includes('\\d{4}')) return '2026-11-19';
  return 'sample';
}
const spec = collection => collection.schema.$jsonSchema || collection.schema.$and[0].$jsonSchema;

test('MongoDB 8 validators, indexes, and fresh database initialization', { timeout: 60000 }, async () => {
  const cache = fileURLToPath(new URL('../../.cache/', import.meta.url));
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(resolve(cache, 'mongo-test-'));
  let server, client;
  try {
    server = await MongoMemoryServer.create({
      binary: { version: '8.0.17', downloadDir:resolve(cache, 'mongodb') },
      instance: { ip:'127.0.0.1', dbPath:directory },
    });
    client = await MongoClient.connect(server.getUri(), { serverSelectionTimeoutMS: 5000 });
    const plans = new Map();
    const samples = new Map();
    let count = 0;
    for (const service of await services()) {
      const plan = (await loadService(service)).plans.find(p => p.store === 'mongodb');
      if (!plan) continue;
      plans.set(service, plan);
      const database = client.db(plan.config.database);
      await initializeMongo(database, plan);
      await assert.rejects(initializeMongo(database, plan), /already contains collections/);
      if (service === 'analytics') {
        const [definition] = plan.collections;
        const index = definition.indexes[0]?.name;
        assert.ok(index);
        const collection = database.collection(definition.collection);
        await collection.dropIndex(index);
        await initializeMongo(database, plan, undefined, true);
        assert.equal(await collection.indexExists(index), true);
        await database.command({ collMod: definition.collection, validationAction: 'warn' });
        await assert.rejects(initializeMongo(database, plan, undefined, true), /differs from its current validator definition/);
        await database.command({ collMod: definition.collection, validationAction: 'error' });
      }
      await initializeMongo(database, plan, undefined, true);
      const role = JSON.parse(await readFile(resolve(plan.directory,'mongodb/runtime-role.json'),'utf8'));
      await database.command({createRole:role.role,privileges:role.privileges,roles:role.roles});
      assert.ok(role.privileges.every(p=>p.resource.db===plan.config.database && !p.resource.collection.startsWith('_')));
      for (const collection of currentCollections(plan)) {
          const doc = sample(spec(collection));
          if (collection.collection === 'conversation') doc.kind = 'group';
          if (collection.collection === 'notification_preference') Object.assign(doc, { enabled:true, frequency:'immediate', time_zone:'UTC' });
          if (collection.collection === 'commute_estimate') doc.estimate_kind = 'route';
          await database.collection(collection.collection).insertOne(doc);
          samples.set(`${service}/${collection.collection}`, doc);
          await assert.rejects(database.collection(collection.collection).insertOne({ ...doc, _id:randomUUID(), unexpected_field:true }), e => errorCode(e) === 121);
          count++;
      }
    }
    assert.equal(count, 37);
    const doc = (s,c,overrides = {}) => ({ ...samples.get(`${s}/${c}`), _id:randomUUID(), ...overrides });
    const insert = (s,c,overrides) => client.db(`roommate_${s}`).collection(c).insertOne(doc(s,c,overrides));
    await assert.rejects(insert('notifications','notification_preference',{}), e => errorCode(e) === 11000);
    const pref = client.db('roommate_notifications').collection('notification_preference');
    const override = doc('notifications','notification_preference',{search_id_ref:randomUUID()});
    delete override.enabled; delete override.frequency; delete override.time_zone;
    await pref.insertOne(override);
    const invalidGlobal = { ...override, _id:randomUUID() }; delete invalidGlobal.search_id_ref;
    await assert.rejects(pref.insertOne(invalidGlobal), e => errorCode(e) === 121);
    await assert.rejects(insert('search','search_attempt',{attempt_number:5}), e => errorCode(e) === 121);
    await assert.rejects(insert('search','commute_estimate',{ estimate_kind:'straight_line', duration_seconds:100 }), e => errorCode(e) === 121);
    const pair = [randomUUID(),randomUUID()].sort();
    const direct = {kind:'direct',direct_account_ids:pair,direct_pair_key:pair.join(':')};
    await insert('messaging','conversation',direct);
    await assert.rejects(insert('messaging','conversation',direct), e => errorCode(e) === 11000);
    await assert.rejects(insert('messaging','conversation',{...direct,direct_pair_key:[...pair].reverse().join(':')}), e => errorCode(e) === 121);
    await assert.rejects(insert('messaging','conversation_member',{}), e => errorCode(e) === 11000);
    await insert('messaging','conversation_member',{left_at:new Date('2026-11-20')});
    const indexes = await client.db('roommate_notifications').collection('delivery_secret').indexes();
    assert.ok(indexes.some(i => i.expireAfterSeconds === 0 && i.key.expires_at === 1));
  } finally {
    if (client) await client.close();
    if (server) await server.stop({ doCleanup:false });
    const target = resolve(directory);
    if (!target.startsWith(resolve(cache)+sep)) throw new Error('Unsafe test cleanup path.');
    await rm(target, { recursive:true, force:true });
  }
});
