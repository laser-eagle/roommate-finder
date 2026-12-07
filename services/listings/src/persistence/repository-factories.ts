import { MongoStore } from '@roommate/persistence';
import { ListingRepository } from './mongodb/repositories/listing.repository.js';
import { ListingRevisionRepository } from './mongodb/repositories/listing_revision.repository.js';


export function createListingsMongo(store:MongoStore) {
  return {
    listing:new ListingRepository(store),
    listing_revision:new ListingRevisionRepository(store),
  };
}
