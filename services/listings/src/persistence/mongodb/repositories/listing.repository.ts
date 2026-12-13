import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { Listing } from '../models/listing.js';

@Injectable()
export class ListingRepository extends DocumentRepository<Listing> {
  constructor(@Inject(getMongoStoreToken('listings')) store:MongoStore) { super(store, 'listing'); }
}
