import { MongoStore } from '@roommate/persistence';
import { FileAssetRepository } from './mongodb/repositories/file_asset.repository.js';
import { FileVersionRepository } from './mongodb/repositories/file_version.repository.js';
import { FileScanRepository } from './mongodb/repositories/file_scan.repository.js';


export function createDocumentsMongo(store:MongoStore) {
  return {
    file_asset:new FileAssetRepository(store),
    file_version:new FileVersionRepository(store),
    file_scan:new FileScanRepository(store),
  };
}
