import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { ListingRepository } from './mongodb/repositories/listing.repository.js';
import { ListingRevisionRepository } from './mongodb/repositories/listing_revision.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { createListingsMongo } from './repository-factories.js';


export interface ListingsMongo {
  readonly listing:ListingRepository;
  readonly listing_revision:ListingRevisionRepository;
}

@Injectable()
export class ListingsRepositories {
  readonly service = 'listings' as const;
  readonly mongodb:Transactional<ListingsMongo>;
  constructor(
    @Inject(getConnectionsToken('listings')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('listings')) store:MongoStore,
    mongo_listing:ListingRepository,
    mongo_listing_revision:ListingRevisionRepository,
  ) {
    this.mongodb = Object.freeze({
      listing:mongo_listing,
      listing_revision:mongo_listing_revision,
      transaction:<Result>(work:(repositories:ListingsMongo) => Promise<Result>) => store.transaction(createListingsMongo, work),
    });
  }
  close():Promise<void> { return this.connections.close(); }
}
