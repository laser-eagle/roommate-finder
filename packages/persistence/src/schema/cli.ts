import { parseArgs } from 'node:util';
import { loadManifest } from './catalog.js';
import { postgres, finishPostgresSetup } from './postgresql.js';
import { mongo } from './mongodb.js';
import { graph } from './neo4j.js';
import { graphConnectionVariables } from '../runtime/neo4j-auth.js';
import type { Environment, SchemaPlan, Store } from './types.js';

type SchemaAction = 'plan' | 'init' | 'ensure' | 'grant-runtime';

export const schemaConnectionVariables: Record<Store, readonly string[]> = {
  postgresql: ['POSTGRES_URL'],
  mongodb: ['MONGODB_URL'],
  neo4j: ['NEO4J_URL', 'NEO4J_USER', 'NEO4J_PASSWORD'],
};

export async function applySchemaPlans(plans: readonly SchemaPlan[], action: SchemaAction, env: Environment): Promise<void> {
  if (action !== 'plan') {
    const missing = [...new Set(plans.flatMap(plan => plan.store === 'neo4j'
      ? graphConnectionVariables(env) : schemaConnectionVariables[plan.store]).filter(name => !env[name]))];
    if (missing.length) throw new Error(`Missing connection configuration: ${missing.join(', ')}.`);
  }

  for (const plan of plans) {
    const prefix = `${plan.service}/${plan.store}`;
    if (action === 'plan') {
      console.log(`${prefix}: ${plan.config.namespace || plan.config.database || plan.config.prefix}`);
      continue;
    }
    const verb = action === 'ensure' && plan.store === 'neo4j' ? 'verified' : 'created';
    const report = (id: string) => console.log(`${prefix}: ${verb} ${id}`);
    const result = plan.store === 'postgresql' ? await postgres(plan, action, env, report)
      : plan.store === 'mongodb' ? await mongo(plan, env, report, action === 'ensure')
      : await graph(plan, env, report);
    console.log(`${prefix}: ${result ? JSON.stringify(result) : 'current'}`);
  }
  if (action === 'ensure' || action === 'init') {
    for (const plan of plans) {
      if (plan.store === 'postgresql' && plan.config.afterInitialize) {
        await finishPostgresSetup(plan, env.POSTGRES_URL!);
      }
    }
  }
}

export function reportSchemaError(error: unknown): void {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : undefined;
  const message = code ? `Database operation failed (${code}).` : error instanceof Error ? error.message : 'Database initialization failed.';
  console.error(message.replace(/(mongodb(?:\+srv)?|postgres(?:ql)?|neo4j(?:\+s)?|bolt(?:\+s)?):\/\/\S+/gi, '[connection URL redacted]'));
  process.exitCode = 1;
}

export async function runSchemaCli(directory:URL, owner:string, args = process.argv.slice(2), env:Environment = process.env):Promise<void> {
  try {
    const { values, positionals } = parseArgs({ args, allowPositionals:true, options:{ store:{ type:'string' }, help:{ type:'boolean' } } });
    if (values.help) { console.log('plan|init|grant-runtime [--store postgresql|mongodb|neo4j]'); return; }
    const action = positionals[0] || 'plan';
    if (positionals.length > 1 || (action !== 'plan' && action !== 'init' && action !== 'grant-runtime')) {
      throw new Error('Select plan, init, or grant-runtime.');
    }
    if (values.store && !['postgresql','mongodb','neo4j'].includes(values.store)) throw new Error('Unknown --store.');
    if (action === 'grant-runtime' && values.store !== 'postgresql') throw new Error('Runtime provisioning requires --store postgresql.');
    const selected = (await loadManifest(directory, owner)).plans.filter(plan => !values.store || plan.store === values.store);
    if (!selected.length) throw new Error('This service owns no schema for the selected store.');
    await applySchemaPlans(selected, action, env);
  } catch (error) {
    reportSchemaError(error);
  }
}
