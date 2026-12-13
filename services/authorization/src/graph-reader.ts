import { Injectable, ServiceUnavailableException, type OnApplicationShutdown } from '@nestjs/common';
import neo4j, { type Driver } from 'neo4j-driver';
import type { HasRelationship } from './relationship.js';

/** Opens a Neo4j driver on the first relationship lookup and closes it on application shutdown. */
@Injectable()
export class GraphReader implements OnApplicationShutdown {
  private driver?: Driver;
  private readonly database = process.env.AUTHORIZATION_NEO4J_DATABASE || 'neo4j';

  /**
   * Reads the requested edge from the configured Neo4j database for each decision.
   * @throws A `ServiceUnavailableException` for a connection or query failure.
   */
  readonly hasRelationship: HasRelationship = async (from, type, to) => {
    try {
      this.driver ??= this.connect();
      const session = this.driver.session({ database: this.database, defaultAccessMode: neo4j.session.READ });
      try {
        const result = await session.run(
          'MATCH (:GraphResource {key: $from})-[edge]->(:GraphResource {key: $to}) ' +
          'WHERE type(edge) = $type RETURN true AS present LIMIT 1',
          { from, type, to }, { timeout: 1500 });
        return result.records.length === 1;
      } finally { await session.close(); }
    } catch { throw new ServiceUnavailableException('Authorization graph unavailable.'); }
  };

  private connect() {
    const url = process.env.AUTHORIZATION_NEO4J_URL;
    if (!url) throw new Error('AUTHORIZATION_NEO4J_URL is required.');
    const user = process.env.AUTHORIZATION_NEO4J_USER;
    const password = process.env.AUTHORIZATION_NEO4J_PASSWORD;
    if (Boolean(user) !== Boolean(password)) throw new Error('Incomplete authorization graph credentials.');
    return neo4j.driver(url, user && password ? neo4j.auth.basic(user, password) : undefined,
      { connectionAcquisitionTimeout: 1500, connectionTimeout: 1500, maxTransactionRetryTime: 0 });
  }

  async onApplicationShutdown() { await this.driver?.close(); }
}
