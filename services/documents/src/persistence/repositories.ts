import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { FileAssetRepository } from './mongodb/repositories/file_asset.repository.js';
import { FileVersionRepository } from './mongodb/repositories/file_version.repository.js';
import { FileScanRepository } from './mongodb/repositories/file_scan.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { createDocumentsMongo } from './repository-factories.js';


export interface DocumentsMongo {
  readonly file_asset:FileAssetRepository;
  readonly file_version:FileVersionRepository;
  readonly file_scan:FileScanRepository;
}

@Injectable()
export class DocumentsRepositories {
  readonly service = 'documents' as const;
  readonly mongodb:Transactional<DocumentsMongo>;
  constructor(
    @Inject(getConnectionsToken('documents')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('documents')) store:MongoStore,
    mongo_file_asset:FileAssetRepository,
    mongo_file_version:FileVersionRepository,
    mongo_file_scan:FileScanRepository,
  ) {
    this.mongodb = Object.freeze({
      file_asset:mongo_file_asset,
      file_version:mongo_file_version,
      file_scan:mongo_file_scan,
      transaction:<Result>(work:(repositories:DocumentsMongo) => Promise<Result>) => store.transaction(createDocumentsMongo, work),
    });
  }
  close():Promise<void> { return this.connections.close(); }
}
