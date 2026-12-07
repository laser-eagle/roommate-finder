import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { BusinessProfile } from '../models/business_profile.js';

@Injectable()
export class BusinessProfileRepository extends DocumentRepository<BusinessProfile> {
  constructor(@Inject(getMongoStoreToken('organizations')) store:MongoStore) { super(store, 'business_profile'); }
}
