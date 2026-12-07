import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { ListingSearchProjection } from '../models/listing_search_projection.js';

@Injectable()
export class ListingSearchProjectionRepository extends DocumentRepository<ListingSearchProjection> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'listing_search_projection'); }
}
