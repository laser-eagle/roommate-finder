import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { ApplicationsRepositories } from './repositories.js';
import { ApplicationProfileRepository } from './mongodb/repositories/application_profile.repository.js';
import { SubmissionSnapshotRepository } from './mongodb/repositories/submission_snapshot.repository.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import entities from './postgresql/entities/index.js';
import { createDataSourceOptions } from './postgresql/data-source.js';
export { ApplicationsRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'applications', directory:new URL('./', import.meta.url), stores:['postgresql', 'mongodb'], postgresOptions:createDataSourceOptions }, env),
        TypeOrmModule.forFeature(entities, 'applications'),
      ],
      providers:[ApplicationProfileRepository, SubmissionSnapshotRepository, ApplicationsRepositories],
      exports:[TypeOrmModule, ApplicationProfileRepository, SubmissionSnapshotRepository, ApplicationsRepositories],
    };
  }
}
