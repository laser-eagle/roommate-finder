import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { DocumentsRepositories } from './repositories.js';
import { FileAssetRepository } from './mongodb/repositories/file_asset.repository.js';
import { FileVersionRepository } from './mongodb/repositories/file_version.repository.js';
import { FileScanRepository } from './mongodb/repositories/file_scan.repository.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import entities from './postgresql/entities/index.js';
import { createDataSourceOptions } from './postgresql/data-source.js';
export { DocumentsRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'documents', directory:new URL('./', import.meta.url), stores:['postgresql', 'mongodb'], postgresOptions:createDataSourceOptions }, env),
        TypeOrmModule.forFeature(entities, 'documents'),
      ],
      providers:[FileAssetRepository, FileVersionRepository, FileScanRepository, DocumentsRepositories],
      exports:[PersistenceModule, TypeOrmModule, FileAssetRepository, FileVersionRepository, FileScanRepository, DocumentsRepositories],
    };
  }
}
