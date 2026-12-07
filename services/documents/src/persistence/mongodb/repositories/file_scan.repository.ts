import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { FileScan } from '../models/file_scan.js';

@Injectable()
export class FileScanRepository extends DocumentRepository<FileScan> {
  constructor(@Inject(getMongoStoreToken('documents')) store:MongoStore) { super(store, 'file_scan'); }
}
