import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { SearchRun } from '../models/search_run.js';

@Injectable()
export class SearchRunRepository extends DocumentRepository<SearchRun> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'search_run'); }
}
