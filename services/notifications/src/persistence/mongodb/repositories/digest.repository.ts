import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { Digest } from '../models/digest.js';

@Injectable()
export class DigestRepository extends DocumentRepository<Digest> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'digest'); }
}
