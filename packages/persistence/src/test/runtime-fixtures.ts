import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import type { Driver } from 'neo4j-driver';
import { loadService, services } from '../dev/workspace.js';
import { initializeMongo } from '../schema/mongodb.js';

export async function mongoFixture() {
  const cache = fileURLToPath(new URL('../../.cache/', import.meta.url));
  await mkdir(cache, { recursive:true });
  const directory = await mkdtemp(resolve(cache, 'repository-test-'));
  let server, client;
  async function close() {
    try { if (client) await client.close(); }
    finally {
      if (server) await server.stop({ doCleanup:false });
      const target = resolve(directory);
      if (!target.startsWith(resolve(cache) + sep)) throw new Error('Unsafe repository fixture cleanup.');
      await rm(target, { recursive:true, force:true });
    }
  }
  try {
    server = await MongoMemoryReplSet.create({
      binary:{ version:'8.0.17', downloadDir:resolve(cache, 'mongodb') },
      instanceOpts:[{ dbPath:directory }],
      replSet:{ count:1, ip:'127.0.0.1', storageEngine:'wiredTiger' },
    });
    const url = server.getUri();
    client = await MongoClient.connect(url, { serverSelectionTimeoutMS:5000 });
    for (const service of await services()) {
      for (const plan of (await loadService(service)).plans.filter(plan => plan.store === 'mongodb')) await initializeMongo(client.db(plan.config.database), plan);
    }
    return { url, client, close };
  } catch (error) { await close(); throw error; }
}

export function sampleDocument(schema, key = '') {
  if (schema.enum) return schema.enum.find(value => value !== null);
  const type = Array.isArray(schema.bsonType) ? schema.bsonType[0] : schema.bsonType;
  if (type === 'object') return Object.fromEntries((schema.required || []).map(name => [name, sampleDocument(schema.properties[name], name)]));
  if (type === 'array') return Array.from({ length:schema.minItems || 0 }, () => sampleDocument(schema.items));
  if (['int','long','double','decimal'].includes(type)) return Math.max(1, schema.minimum || 0);
  if (type === 'bool') return true;
  if (type === 'date') return new Date(/end|expir|complet|finish/.test(key) ? '2030-11-20T12:00:00Z' : '2030-11-19T12:00:00Z');
  if (schema.pattern?.includes('[0-9a-f]')) return randomUUID();
  if (schema.pattern?.includes('[A-Z]')) return 'USD';
  if (schema.pattern?.includes('0-3')) return '12:00';
  if (schema.pattern?.includes('\\d{4}')) return '2030-11-19';
  return 'sample';
}

// Only a driver contract double. It does not claim to execute Cypher on Neo4j.
export function graphDouble(contract, handler:(query:string, parameters:Record<string, any>) => Promise<{ records:any[] }> = async () => ({ records:[] })) {
  const calls = [], sessions = [];
  let closed = false;
  const driver = {
    async verifyConnectivity() {},
    async close() { closed = true; },
    session(options) {
      const session = {
        closed:false, options,
        async close() { this.closed = true; },
        async run(query, parameters) {
          calls.push({ query, parameters });
          if (query.startsWith('SHOW CONSTRAINTS')) return { records:[...contract.nodes, ...contract.relationships].map(definition => ({ toObject:() => ({
            type:'UNIQUENESS', entityType:definition.label ? 'NODE' : 'RELATIONSHIP', labelsOrTypes:[definition.label || definition.type], properties:[definition.key],
          }) })) };
          return handler(query, parameters);
        },
        executeWrite:async work => work(session),
        executeRead:async work => work(session),
      };
      sessions.push(session); return session;
    },
  };
  return { driver:driver as unknown as Driver, calls, sessions, get closed() { return closed; } };
}
