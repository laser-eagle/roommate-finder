import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { DigestItem } from '../models/digest_item.js';

@Injectable()
export class DigestItemRepository extends DocumentRepository<DigestItem> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'digest_item'); }
}
