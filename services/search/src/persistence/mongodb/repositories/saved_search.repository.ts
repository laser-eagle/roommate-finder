import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { SavedSearch } from '../models/saved_search.js';

@Injectable()
export class SavedSearchRepository extends DocumentRepository<SavedSearch> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'saved_search'); }
}
