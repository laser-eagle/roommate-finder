import { readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Manifest, SchemaPlan, Owner, Store } from './types.js';

export const identifier = /^[a-z][a-z0-9_]*$/;
export function assertIdentifier(value: string): string {
  if (!identifier.test(value)) throw new Error(`Invalid database identifier: ${value}`);
  return value;
}
/** Authentication retains the schema, runtime role and rows created under its original service name. */
export function postgresNamespace(service: string): string {
  if (service === 'auth') throw new Error('The auth schema belongs to authentication.');
  return service === 'authentication' ? 'auth' : assertIdentifier(service);
}

export function contained(base: string, child: string): string {
  const path = resolve(base, child);
  const rel = relative(base, path);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || resolve(rel) === rel) throw new Error('Schema files must stay inside their persistence directory.');
  return path;
}
/** Loads the current service-owned schema without database version history. */
export async function loadManifest(location: URL | string, expectedOwner?: string): Promise<Owner> {
  const directory = location instanceof URL ? fileURLToPath(location) : resolve(location);
  const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8')) as Manifest;
  const service = assertIdentifier(manifest.service);
  if (!['source','compiled'].includes(manifest.format) || (expectedOwner && service !== expectedOwner)) throw new Error('Invalid service manifest.');
  const plans: SchemaPlan[] = [];
  for (const [name, config] of Object.entries(manifest.stores)) {
    if (!['postgresql','mongodb','neo4j'].includes(name)) throw new Error(`Unsupported store: ${name}`);
    const store = name as Store;
    if (store === 'postgresql' && (config.namespace !== postgresNamespace(service) || config.engine !== 'typeorm' || !config.dataSource || !config.entities)) throw new Error('PostgreSQL owner mismatch.');
    if (store === 'mongodb' && config.database !== `roommate_${service}`) throw new Error('MongoDB owner mismatch.');
    if (store === 'neo4j' && config.prefix !== service) throw new Error('Neo4j owner mismatch.');
    for (const path of [config.dataSource, config.entities, config.bootstrap, config.afterInitialize, config.collections, config.definition, config.contract]) {
      if (path) contained(directory, path);
    }
    const plan: SchemaPlan = { service, store, config, directory, source:'', collections:[],
      contract:{ nodes:[], relationships:[], relationshipProperties:{}, rules:[] } };
    if (store === 'mongodb') {
      plan.collections = JSON.parse(await readFile(contained(directory, config.collections!), 'utf8')).collections;
      const seen = new Set<string>();
      for (const collection of plan.collections) {
        assertIdentifier(collection.collection);
        if (seen.has(collection.collection)) throw new Error('Duplicate collection.');
        seen.add(collection.collection);
        collection.schema = JSON.parse(await readFile(contained(join(directory, store), collection.validator), 'utf8'));
      }
    }
    if (store === 'neo4j') {
      const path = contained(directory, config.definition!);
      plan.contract = JSON.parse(await readFile(contained(directory, config.contract!), 'utf8'));
      plan.source = manifest.format === 'compiled' ? (await import(pathToFileURL(path).href)).default : await readFile(path, 'utf8');
    }
    plans.push(plan);
  }
  return { service, manifest, plans };
}
