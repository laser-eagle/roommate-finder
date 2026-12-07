import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { SearchChangeSignal } from '../models/search_change_signal.js';

@Injectable()
export class SearchChangeSignalRepository extends DocumentRepository<SearchChangeSignal> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'search_change_signal'); }
}
