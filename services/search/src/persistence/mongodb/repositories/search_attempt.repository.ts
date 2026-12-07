import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { SearchAttempt } from '../models/search_attempt.js';

@Injectable()
export class SearchAttemptRepository extends DocumentRepository<SearchAttempt> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'search_attempt'); }
}
