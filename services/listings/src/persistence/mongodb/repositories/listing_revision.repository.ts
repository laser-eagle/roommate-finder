import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { ListingRevision } from '../models/listing_revision.js';

@Injectable()
export class ListingRevisionRepository extends DocumentRepository<ListingRevision> {
  constructor(@Inject(getMongoStoreToken('listings')) store:MongoStore) { super(store, 'listing_revision'); }
}
