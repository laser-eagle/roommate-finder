import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { CommuteEstimate } from '../models/commute_estimate.js';

@Injectable()
export class CommuteEstimateRepository extends DocumentRepository<CommuteEstimate> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'commute_estimate'); }
}
