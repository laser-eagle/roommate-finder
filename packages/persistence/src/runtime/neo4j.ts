import type { Driver, ManagedTransaction } from 'neo4j-driver';
import type { GraphContract, GraphNode, GraphEdge } from '../schema/types.js';
import type { GraphNodeRepository, GraphRelationshipRepository, GraphRepositorySet, Transactional } from './types.js';
type Execute = <Result>(write:boolean, work:(transaction:ManagedTransaction) => Promise<Result>) => Promise<Result>;
import neo4j from 'neo4j-driver';
import { activeScope, page, uuid } from './values.js';
import { output, properties, sameProjection, validateContract, validateEndpoints } from './graph-values.js';

function versionCondition(definition:GraphNode, variable:string) {
  const versions = Object.keys(definition.properties).filter(key => key.endsWith('_version'));
  return `(${versions.map(key => `coalesce(${variable}.${key}, 0) <= $properties.${key}`).join(' AND ')}) AND (${versions.map(key => `coalesce(${variable}.${key}, 0) < $properties.${key}`).join(' OR ')})`;
}

function nodeRepository(definition:GraphNode, execute:Execute):GraphNodeRepository<Record<string, unknown>> {
  const { label, key } = definition;
  return Object.freeze({
    async findById(id:string) {
      const result = await execute(false, tx => tx.run(`MATCH (n:${label} {${key}:$id}) RETURN properties(n) AS value`, { id:uuid(id) }));
      return result.records.length ? output(result.records[0].get('value')) : null;
    },
    async put(value:Record<string, unknown>) {
      const prepared = properties(value, definition.properties);
      const result = await execute(true, tx => tx.run(`MERGE (n:${label} {${key}:$id})
        SET n._repository_lock = true
        WITH n, ${versionCondition(definition, 'n')} AS applied
        FOREACH (ignored IN CASE WHEN applied THEN [1] ELSE [] END | SET n += $properties)
        REMOVE n._repository_lock
        RETURN properties(n) AS value, applied`, { id:value[key], properties:prepared }));
      return { value:output(result.records[0].get('value')), applied:result.records[0].get('applied') };
    },
    async deleteById(id:string) {
      // DELETE refuses attached relationships, including relationships owned by another namespace.
      const result = await execute(true, tx => tx.run(`MATCH (n:${label} {${key}:$id}) DELETE n RETURN count(*) AS removed`, { id:uuid(id) }));
      return result.records[0].get('removed').toNumber() === 1;
    },
  });
}

function edgeRepository(definition:GraphEdge, contract:GraphContract, execute:Execute):GraphRelationshipRepository<Record<string, unknown>, string> {
  const { type, key, from, to } = definition;
  const fromKey = contract.nodes.find(node => node.label === from)!.key;
  const toKey = contract.nodes.find(node => node.label === to)!.key;
  const search = type === 'SEARCH_COMPATIBLE_WITH';
  const scope = `(a:${from})-[r:${type}]->(b:${to})`;
  function id(value:unknown):string {
    if (search) return uuid(value);
    if (typeof value !== 'string' || !value.trim()) throw new Error('A relationship source key is required.');
    return value;
  }
  return Object.freeze({
    async findById(value:string) {
      const result = await execute(false, tx => tx.run(`MATCH ${scope} WHERE r.${key} = $id${search ? ' AND r.expires_at > datetime()' : ''} RETURN properties(r) AS value`, { id:id(value) }));
      return result.records.length ? output(result.records[0].get('value')) : null;
    },
    async findFrom(source:string, options = {}) {
      const { limit, offset, order } = page(options, [key]);
      const result = await execute(false, tx => tx.run(`MATCH ${scope} WHERE a.${fromKey} = $from${search ? ' AND r.expires_at > datetime()' : ''}
        RETURN properties(r) AS value ORDER BY r.${key} ${order[key] || 'ASC'} SKIP $offset LIMIT $limit`,
      { from:uuid(source), offset:neo4j.int(offset), limit:neo4j.int(limit) }));
      return result.records.map(record => output(record.get('value')));
    },
    async put(source:string, destination:string, value:Record<string, unknown>) {
      const prepared = properties(value, contract.relationshipProperties);
      validateEndpoints(type, source, destination, value);
      return execute(true, async tx => {
        const result = await tx.run(`MATCH (a:${from} {${fromKey}:$from}), (b:${to} {${toKey}:$to})
          MERGE (a)-[r:${type} {${key}:$id}]->(b)
          SET r._repository_lock = true
          WITH r, ${search ? 'r.evaluation_key IS NULL' : 'coalesce(r.source_version, 0) < $properties.source_version'} AS applied
          FOREACH (ignored IN CASE WHEN applied THEN [1] ELSE [] END | SET r += $properties)
          REMOVE r._repository_lock
          RETURN properties(r) AS value, applied`,
        { from:source, to:destination, id:id(value[key]), properties:prepared });
        if (!result.records.length) throw new Error('Both owned graph endpoints must exist before the relationship.');
        const stored = output(result.records[0].get('value'));
        if (search && !sameProjection(stored, value)) throw new Error('An immutable search evaluation already has different content.');
        return { value:stored, applied:result.records[0].get('applied') };
      });
    },
    async deleteById(value:string) {
      const result = await execute(true, tx => tx.run(`MATCH ${scope} WHERE r.${key} = $id DELETE r RETURN count(*) AS removed`, { id:id(value) }));
      return result.records[0].get('removed').toNumber() === 1;
    },
  });
}

export function graphRepositories(driver:Driver, database:string, contract:GraphContract, assertActive:() => void, transaction?:ManagedTransaction):Transactional<GraphRepositorySet> {
  async function execute<Result>(write:boolean, work:(transaction:ManagedTransaction) => Promise<Result>):Promise<Result> {
    assertActive();
    if (transaction) return work(transaction);
    const session = driver.session({ database, defaultAccessMode:write ? neo4j.session.WRITE : neo4j.session.READ });
    try { return await session[write ? 'executeWrite' : 'executeRead'](work, { timeout:10000 }); }
    finally { await session.close(); }
  }
  return Object.freeze({
    nodes:Object.freeze(Object.fromEntries(contract.nodes.map(definition => [definition.label, nodeRepository(definition, execute)]))),
    relationships:Object.freeze(Object.fromEntries(contract.relationships.map(definition => [definition.type, edgeRepository(definition, contract, execute)]))),
    async transaction<Result>(work:(repositories:GraphRepositorySet) => Promise<Result>):Promise<Result> {
      assertActive();
      if (transaction) throw new Error('Nested repository transactions are not supported.');
      const scope = activeScope(assertActive);
      try { return await execute(true, tx => work(graphRepositories(driver, database, contract, scope.assert, tx))); }
      finally { scope.end(); }
    },
  });
}

export async function verifyGraph(driver:Driver, database:string, contract:GraphContract, service:string) {
  validateContract(contract, service);
  await driver.verifyConnectivity({ database });
  const session = driver.session({ database, defaultAccessMode:neo4j.session.READ });
  try {
    const result = await session.run('SHOW CONSTRAINTS YIELD name, type, entityType, labelsOrTypes, properties WHERE name STARTS WITH $prefix RETURN *', { prefix:`${service}_` }, { timeout:5000 });
    const constraints = result.records.map(record => record.toObject());
    for (const definition of [...contract.nodes, ...contract.relationships]) {
      const label = 'label' in definition ? definition.label : definition.type;
      const entity = 'label' in definition ? 'NODE' : 'RELATIONSHIP';
      if (!constraints.some(item => item.type.includes('UNIQUENESS') && item.entityType === entity && item.labelsOrTypes.join() === label && item.properties.join() === definition.key)) {
        throw new Error('An owned graph uniqueness constraint is missing. Initialize the database before startup.');
      }
    }
  } finally { await session.close(); }
}
