import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { OrganizationsRepositories } from './repositories.js';
import { BusinessProfileRepository } from './mongodb/repositories/business_profile.repository.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import entities from './postgresql/entities/index.js';
import { createDataSourceOptions } from './postgresql/data-source.js';
export { OrganizationsRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'organizations', directory:new URL('./', import.meta.url), stores:['postgresql', 'mongodb'], postgresOptions:createDataSourceOptions }, env),
        TypeOrmModule.forFeature(entities, 'organizations'),
      ],
      providers:[BusinessProfileRepository, OrganizationsRepositories],
      exports:[TypeOrmModule, BusinessProfileRepository, OrganizationsRepositories],
    };
  }
}
