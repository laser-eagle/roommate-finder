import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { ListingsRepositories } from './repositories.js';
import { ListingRepository } from './mongodb/repositories/listing.repository.js';
import { ListingRevisionRepository } from './mongodb/repositories/listing_revision.repository.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import entities from './postgresql/entities/index.js';
import { createDataSourceOptions } from './postgresql/data-source.js';
export { ListingsRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'listings', directory:new URL('./', import.meta.url), stores:['postgresql', 'mongodb'], postgresOptions:createDataSourceOptions }, env),
        TypeOrmModule.forFeature(entities, 'listings'),
      ],
      providers:[ListingRepository, ListingRevisionRepository, ListingsRepositories],
      exports:[TypeOrmModule, ListingRepository, ListingRevisionRepository, ListingsRepositories],
    };
  }
}
