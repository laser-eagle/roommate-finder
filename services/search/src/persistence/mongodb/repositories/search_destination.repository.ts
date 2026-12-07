import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { SearchDestination } from '../models/search_destination.js';

@Injectable()
export class SearchDestinationRepository extends DocumentRepository<SearchDestination> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'search_destination'); }
}
