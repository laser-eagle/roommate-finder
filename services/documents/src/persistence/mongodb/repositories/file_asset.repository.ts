import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { FileAsset } from '../models/file_asset.js';

@Injectable()
export class FileAssetRepository extends DocumentRepository<FileAsset> {
  constructor(@Inject(getMongoStoreToken('documents')) store:MongoStore) { super(store, 'file_asset'); }
}
