import { Injectable, Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { GraphStore } from '../graph-store.js';
import { createDataSourceOptions } from './postgresql/data-source.js';

@Injectable()
export class GraphRepositories {
  constructor(readonly neo4j: GraphStore) {}
}

@Module({})
export class DatabaseModule {
  static register(env: Environment = process.env): DynamicModule {
    return { module: DatabaseModule,
      imports: [PersistenceModule.register({ service: 'graph', stores: ['postgresql','neo4j'],
        directory: new URL('./', import.meta.url), postgresOptions: createDataSourceOptions, exposeGraphDriver: true }, env)],
      providers: [GraphStore, GraphRepositories], exports: [PersistenceModule, GraphRepositories] };
  }
}
