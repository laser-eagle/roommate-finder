import neo4j, { type AuthToken } from 'neo4j-driver';
import type { Environment } from '../schema/types.js';

export function graphConnectionVariables(env: Environment, runtime = false): string[] {
  const prefix = runtime ? 'NEO4J_RUNTIME' : 'NEO4J';
  return env[`${prefix}_AUTH`] === 'none'
    ? [`${prefix}_URL`]
    : [`${prefix}_URL`, `${prefix}_USER`, `${prefix}_PASSWORD`];
}

export function graphAuth(env: Environment, runtime = false): AuthToken | undefined {
  const missing = graphConnectionVariables(env, runtime).filter(name => !env[name]?.trim());
  if (missing.length) throw new Error(`Missing Neo4j connection configuration: ${missing.join(', ')}.`);
  const prefix = runtime ? 'NEO4J_RUNTIME' : 'NEO4J';
  return env[`${prefix}_AUTH`] === 'none'
    ? undefined
    : neo4j.auth.basic(env[`${prefix}_USER`]!, env[`${prefix}_PASSWORD`]!);
}
