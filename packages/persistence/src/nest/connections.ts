import { currentCollections } from '../schema/collections.js';
import { Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { MongoClient } from 'mongodb';
import type { Driver } from 'neo4j-driver';
import { verifyPostgres } from '../runtime/postgresql.js';
import { verifyMongo } from '../runtime/mongodb.js';
import { verifyGraph } from '../runtime/neo4j.js';
import { RepositoryScope } from '../runtime/scope.js';
import type { RuntimeConfiguration } from './configuration.js';

@Injectable()
export class ServiceConnections implements OnModuleInit, OnApplicationShutdown {
  private closing?:Promise<void>;
  private state:'new' | 'ready' | 'closed' = 'new';
  constructor(
    private readonly config:RuntimeConfiguration,
    readonly scope:RepositoryScope,
    private readonly source?:DataSource,
    private readonly mongo?:MongoClient,
    private readonly graph?:Driver,
  ) {}
  async onModuleInit():Promise<void> {
    if (this.state === 'ready') return;
    if (this.state === 'closed') throw new Error('Persistence initialization cannot restart after shutdown.');
    const { definition, owner, env } = this.config;
    let stage = 'configuration';
    try {
      if (this.source) {
        stage = 'postgresql';
        const schema = owner.plans.find(plan => plan.store === 'postgresql')!.config.namespace!;
        const options = this.source.options;
        if (options.type !== 'postgres' || options.schema !== schema || options.synchronize || options.migrationsRun || options.dropSchema) throw new Error('Unsafe runtime DataSource.');
        if (!this.source.isInitialized) await this.source.initialize();
        await verifyPostgres(this.source, schema);
      }
      if (this.mongo) {
        stage = 'mongodb';
        const plan = owner.plans.find(plan => plan.store === 'mongodb')!;
        await this.mongo.connect();
        await verifyMongo(this.mongo.db(plan.config.database), currentCollections(plan));
      }
      if (this.graph) {
        stage = 'neo4j';
        const plan = owner.plans.find(plan => plan.store === 'neo4j')!;
        await verifyGraph(this.graph, env.NEO4J_RUNTIME_DATABASE || 'neo4j', plan.contract, definition.service);
      }
      this.state = 'ready';
      this.scope.activate();
    } catch (error) {
      await this.close().catch(() => {});
      const code = typeof error === 'object' && error && 'code' in error && typeof error.code === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(error.code) ? ` (${error.code})` : '';
      throw new Error(`${definition.service} ${stage} runtime initialization failed${code}. Check runtime credentials, ownership grants, and database initialization.`);
    }
  }
  close():Promise<void> {
    this.state = 'closed';
    this.scope.close();
    return this.closing ||= (async () => {
      const results = await Promise.allSettled([
        async () => { if (this.source?.isInitialized) await this.source.destroy(); },
        async () => { await this.mongo?.close(); },
        async () => { await this.graph?.close(); },
      ].map(async close => close()));
      if (results.some(result => result.status === 'rejected')) throw new Error(`${this.config.definition.service} database shutdown failed.`);
    })();
  }
  onApplicationShutdown():Promise<void> { return this.close(); }
}
