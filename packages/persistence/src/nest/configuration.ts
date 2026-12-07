import type { DataSourceOptions } from 'typeorm';
import { loadManifest } from '../schema/catalog.js';
import type { Environment, Owner, Store } from '../schema/types.js';
import { graphConnectionVariables } from '../runtime/neo4j-auth.js';

export interface ServiceDefinition {
  service:string;
  directory:URL;
  stores:readonly Store[];
  postgresOptions?:(url:string) => DataSourceOptions;
  exposeGraphDriver?:boolean;
}
export interface RuntimeConfiguration { definition:ServiceDefinition; owner:Owner; env:Environment }
const required:Record<Store, string[]> = {
  postgresql:['POSTGRES_RUNTIME_URL'], mongodb:['MONGODB_RUNTIME_URL'],
  neo4j:['NEO4J_RUNTIME_URL','NEO4J_RUNTIME_USER','NEO4J_RUNTIME_PASSWORD'],
};
export async function configuration(definition:ServiceDefinition, env:Environment):Promise<RuntimeConfiguration> {
  const owner = await loadManifest(definition.directory, definition.service);
  if (!owner.plans.length || owner.plans.map(plan => plan.store).sort().join() !== [...definition.stores].sort().join()) throw new Error('Runtime store registration differs from service ownership.');
  const missing = owner.plans.flatMap(plan => plan.store === 'neo4j'
    ? graphConnectionVariables(env, true) : required[plan.store]).filter(name => typeof env[name] !== 'string' || !env[name]!.trim());
  if (missing.length) throw new Error(`${definition.service} runtime requires: ${missing.join(', ')}.`);
  return { definition, owner, env:{ ...env } };
}
