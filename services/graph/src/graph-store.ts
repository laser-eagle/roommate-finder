import { Injectable, Inject } from '@nestjs/common';
import { getGraphDriverToken } from '@roommate/persistence';
import neo4j, { type Driver } from 'neo4j-driver';
import { edgeTypes, keyOf, relationshipTypes, type Mapping, type Projection } from './persistence/mappings.js';

@Injectable()
export class GraphStore {
  private readonly database = process.env.NEO4J_RUNTIME_DATABASE || 'neo4j';

  constructor(@Inject(getGraphDriverToken('graph')) private readonly driver: Driver) {}

  async retirePreviousMappings() {
    const session = this.driver.session({ database: this.database });
    try {
      await session.run(`MATCH (:GraphResource)-[r:GRAPH_MEMBER_OF|GRAPH_BELONGS_TO|GRAPH_ADVERTISES]->(:GraphResource)
        CALL (r) { DELETE r } IN TRANSACTIONS OF 256 ROWS`);
      await session.run(`MATCH (n:GraphResource) WHERE n.kind IN ['Organization','Property','Listing']
        CALL (n) { DELETE n } IN TRANSACTIONS OF 256 ROWS`);
    } finally { await session.close(); }
  }

  async inventory(type: string, kind: string, after: string): Promise<string[]> {
    if (type !== 'node' && !relationshipTypes.includes(type)) throw Error('Unknown graph relationship');
    const match = type === 'node' ? 'MATCH (n:GraphResource) WITH n.key AS key'
      : `MATCH (:GraphResource)-[r:${type}]->(:GraphResource) WITH r.source AS key`;
    const session = this.driver.session({ database: this.database, defaultAccessMode: neo4j.session.READ });
    try {
      const page = await session.run(match + ' WHERE key STARTS WITH $prefix AND key > $after RETURN key ORDER BY key LIMIT 256',
        { prefix: kind + '/', after }, { timeout: 10000 });
      return page.records.map(r => r.get('key'));
    } finally { await session.close(); }
  }

  async apply(mapping: Mapping, id: string, value: Projection): Promise<boolean> {
    const session = this.driver.session({ database: this.database });
    const key = keyOf(mapping.kind, id);
    try {
      return await session.executeWrite(async tx => {
        if (!mapping.edgeOnly) {
          if (value.node) {
            await tx.run(`MERGE (n:GraphResource {key:$key}) SET n:${mapping.kind}, n.kind=$kind, n.id=$id`, { key, kind: mapping.kind, id });
          } else {
            // Remove only relationships owned by this service before removing its node.
            await tx.run(`MATCH (n:GraphResource {key:$key})-[r:${relationshipTypes.join('|')}]-() DELETE r`, { key });
            await tx.run('MATCH (n:GraphResource {key:$key}) DELETE n', { key });
          }
        }
        if (!mapping.edge) return true;
        const { type, inverse } = mapping.edge;
        const link = value.link;
        for (const name of edgeTypes(mapping)) {
          const from = name === inverse ? link?.to : link?.from;
          const to = name === inverse ? link?.from : link?.to;
          await tx.run(`MATCH (a:GraphResource)-[r:${name} {source:$key}]->(b:GraphResource)
            WHERE $from IS NULL OR a.key <> $from OR b.key <> $to DELETE r`,
            { key, from: from ?? null, to: to ?? null });
        }
        if (!link) return true;
        const reverse = inverse ? `MERGE (b)-[:${inverse} {source:$key}]->(a)` : '';
        const result = await tx.run(`MATCH (a:GraphResource {key:$from}), (b:GraphResource {key:$to})
          MERGE (a)-[:${type} {source:$key}]->(b) ${reverse} RETURN a.key AS source`,
          { key, from: link.from, to: link.to });
        return result.records.length === 1;
      }, { timeout: 5000 });
    } finally { await session.close(); }
  }

  async resource(kind: string, id: string, after: string, limit: number) {
    const session = this.driver.session({ database: this.database, defaultAccessMode: neo4j.session.READ });
    try {
      return await session.executeRead(async tx => {
        const key = keyOf(kind, id);
        const node = await tx.run('MATCH (n:GraphResource {key:$key}) RETURN n.id AS id', { key });
        if (!node.records.length) return null;
        const result = await tx.run(`MATCH (n:GraphResource {key:$key})-[r:${relationshipTypes.join('|')}]-(other:GraphResource)
          WITH r, r.source + '#' + type(r) AS cursor WHERE cursor > $after
          RETURN type(r) AS type, startNode(r).key AS from, endNode(r).key AS to, cursor
          ORDER BY cursor LIMIT $limit`, { key, after, limit: neo4j.int(limit + 1) });
        const page = result.records.slice(0, limit);
        return { kind, id, relationships: page.map(r => ({
          type: String(r.get('type')), from: r.get('from'), to: r.get('to'),
        })), nextCursor: result.records.length > limit ? String(page.at(-1)!.get('cursor')) : undefined };
      }, { timeout: 5000 });
    } finally { await session.close(); }
  }
}
