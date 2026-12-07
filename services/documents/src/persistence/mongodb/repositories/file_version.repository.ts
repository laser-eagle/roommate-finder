import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { FileVersion } from '../models/file_version.js';

@Injectable()
export class FileVersionRepository extends DocumentRepository<FileVersion> {
  constructor(@Inject(getMongoStoreToken('documents')) store:MongoStore) { super(store, 'file_version'); }
}
