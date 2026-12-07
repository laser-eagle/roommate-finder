import { AccountEmailRepository } from './postgresql/repositories/account_email.repository.js';
import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { TypeOrmModule } from '@nestjs/typeorm';
import entities from './postgresql/entities/index.js';
import { createDataSourceOptions } from './postgresql/data-source.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'accounts', directory:new URL('./', import.meta.url), stores:['postgresql'], postgresOptions:createDataSourceOptions }, env),
        TypeOrmModule.forFeature(entities, 'accounts'),
      ],
      providers:[AccountEmailRepository],
      exports:[TypeOrmModule, AccountEmailRepository],
    };
  }
}
