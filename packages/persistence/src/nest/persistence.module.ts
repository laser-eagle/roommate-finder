import { currentCollections } from '../schema/collections.js';
import { Module, type DynamicModule, type Provider } from '@nestjs/common';
import { TypeOrmModule, getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MongoClient } from 'mongodb';
import neo4j, { type Driver } from 'neo4j-driver';
import type { Environment } from '../schema/types.js';
import { RepositoryScope } from '../runtime/scope.js';
import { MongoStore } from '../runtime/document-repository.js';
import { graphRepositories } from '../runtime/neo4j.js';
import { graphAuth } from '../runtime/neo4j-auth.js';
import { configuration, type RuntimeConfiguration, type ServiceDefinition } from './configuration.js';
import { ServiceConnections } from './connections.js';
import { getConfigurationToken, getConnectionsToken, getGraphDriverToken, getGraphStoreToken, getMongoClientToken, getMongoStoreToken, getScopeToken } from './tokens.js';

@Module({})
class ConfigurationModule {}

@Module({})
export class PersistenceModule {
  static register(definition:ServiceDefinition, env:Environment = process.env):DynamicModule {
    const owner = definition.service;
    const configToken = getConfigurationToken(owner), scopeToken = getScopeToken(owner);
    const configurationModule:DynamicModule = {
      module:ConfigurationModule,
      providers:[{ provide:configToken, useFactory:() => configuration(definition, env) }],
      exports:[configToken],
    };
    const imports:DynamicModule[] = [configurationModule];
    const exported:(string | typeof TypeOrmModule)[] = [scopeToken, getConnectionsToken(owner)];
    const providers:Provider[] = [{ provide:scopeToken, useFactory:() => new RepositoryScope(owner) }];
    const sql = definition.stores.includes('postgresql'), mongo = definition.stores.includes('mongodb'), graph = definition.stores.includes('neo4j');
    if (sql) {
      imports.push(TypeOrmModule.forRootAsync({
        name:owner, imports:[configurationModule], inject:[configToken],
        useFactory:(config:RuntimeConfiguration) => ({
          ...definition.postgresOptions!(config.env.POSTGRES_RUNTIME_URL!), name:owner,
          manualInitialization:true, autoLoadEntities:false, retryAttempts:1, retryDelay:0,
        }),
        dataSourceFactory:async options => new DataSource(options!),
      }));
      exported.push(TypeOrmModule);
    }
    if (mongo) {
      providers.push({ provide:getMongoClientToken(owner), inject:[configToken], useFactory:(config:RuntimeConfiguration) => new MongoClient(config.env.MONGODB_RUNTIME_URL!, {
        maxPoolSize:10, minPoolSize:0, serverSelectionTimeoutMS:5000, connectTimeoutMS:5000, waitQueueTimeoutMS:5000, socketTimeoutMS:30000, promoteLongs:false,
      }) });
      providers.push({ provide:getMongoStoreToken(owner), inject:[configToken, scopeToken, getMongoClientToken(owner)], useFactory:(config:RuntimeConfiguration, scope:RepositoryScope, client:MongoClient) => {
        const plan = config.owner.plans.find(plan => plan.store === 'mongodb')!;
        return new MongoStore(client, client.db(plan.config.database), currentCollections(plan), scope);
      } });
      exported.push(getMongoStoreToken(owner), getMongoClientToken(owner));
    }
    if (graph) {
      providers.push({ provide:getGraphDriverToken(owner), inject:[configToken], useFactory:(config:RuntimeConfiguration) => neo4j.driver(config.env.NEO4J_RUNTIME_URL!, graphAuth(config.env, true), {
        maxConnectionPoolSize:10, connectionTimeout:5000, connectionAcquisitionTimeout:5000, maxTransactionRetryTime:0,
      }) });
      providers.push({ provide:getGraphStoreToken(owner), inject:[configToken, scopeToken, getGraphDriverToken(owner)], useFactory:(config:RuntimeConfiguration, scope:RepositoryScope, driver:Driver) => {
        const plan = config.owner.plans.find(plan => plan.store === 'neo4j')!;
        return graphRepositories(driver, config.env.NEO4J_RUNTIME_DATABASE || 'neo4j', plan.contract, scope.assert);
      } });
      exported.push(getGraphStoreToken(owner));
      if (definition.exposeGraphDriver) exported.push(getGraphDriverToken(owner));
    }
    providers.push({
      provide:getConnectionsToken(owner),
      inject:[configToken, scopeToken, ...(sql ? [getDataSourceToken(owner)] : []), ...(mongo ? [getMongoClientToken(owner)] : []), ...(graph ? [getGraphDriverToken(owner)] : [])],
      useFactory:(config:RuntimeConfiguration, scope:RepositoryScope, ...resources:unknown[]) => {
        const source = sql ? resources.shift() as DataSource : undefined;
        const client = mongo ? resources.shift() as MongoClient : undefined;
        const driver = graph ? resources.shift() as Driver : undefined;
        return new ServiceConnections(config, scope, source, client, driver);
      },
    });
    return { module:PersistenceModule, imports, providers, exports:exported };
  }
}
