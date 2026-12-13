import type { Session } from 'neo4j-driver';
import type { Environment, SchemaPlan, Report } from './types.js';
interface GraphStatement { kind:string; name:string; entity:string; label:string; property:string }
import neo4j from 'neo4j-driver';
import { graphAuth } from '../runtime/neo4j-auth.js';
import { ownsRelationshipType } from './graph-ownership.js';

export function graphStatements(source:string, service:string) {
  return source.replace(/^\s*\/\/.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean).map(query => {
    const match = query.match(/^CREATE (CONSTRAINT|INDEX) (\w+) IF NOT EXISTS FOR (?:\(n:(\w+)\)|\(\)-\[r:(\w+)\]-\(\)) (?:REQUIRE [nr]\.(\w+) IS UNIQUE|ON \([nr]\.(\w+)\))$/);
    if (!match) throw new Error('Unsupported graph schema statement. Only named, replayable schema DDL is accepted.');
    const [, kind, name, node, relationship, uniqueProperty, indexProperty] = match;
    const nodePrefix = service[0].toUpperCase() + service.slice(1);
    if (!name.startsWith(`${service}_`) || (node && !node.startsWith(nodePrefix)) ||
        (relationship && !ownsRelationshipType(service, relationship))) {
      throw new Error('Graph schema crosses a service namespace.');
    }
    if ((kind === 'CONSTRAINT') !== Boolean(uniqueProperty)) throw new Error('Invalid graph DDL kind.');
    return { query, kind, name, label: node || relationship, entity: node ? 'NODE' : 'RELATIONSHIP', property: uniqueProperty || indexProperty };
  });
}
async function verifyDefinition(session:Session, statement:GraphStatement) {
  const command = statement.kind === 'CONSTRAINT' ? 'SHOW CONSTRAINTS' : 'SHOW INDEXES';
  const result = await session.run(`${command} YIELD name, type, entityType, labelsOrTypes, properties WHERE name = $name RETURN *`, { name: statement.name });
  if (result.records.length !== 1) throw new Error(`Missing graph schema object ${statement.name}.`);
  const row = result.records[0].toObject();
  if (row.entityType !== statement.entity || row.labelsOrTypes.join() !== statement.label ||
      row.properties.join() !== statement.property ||
      (statement.kind === 'CONSTRAINT' ? !row.type.includes('UNIQUENESS') : row.type !== 'RANGE')) {
    throw new Error(`Graph schema object differs: ${statement.name}.`);
  }
}
export async function graph(plan:SchemaPlan, env:Environment, report:Report) {
  const auth = graphAuth(env);
  const driver = neo4j.driver(env.NEO4J_URL!, auth, {
    connectionTimeout: 5000, connectionAcquisitionTimeout: 5000, maxTransactionRetryTime: 0,
  });
  const session = driver.session({ database: env.NEO4J_DATABASE || 'neo4j' });
  try {
    for (const statement of graphStatements(plan.source, plan.service)) {
      await session.run(statement.query, {}, { timeout: 30000 });
      await verifyDefinition(session, statement);
      report(statement.name);
    }
  } finally {
    try { await session.close(); } finally { await driver.close(); }
  }
}
