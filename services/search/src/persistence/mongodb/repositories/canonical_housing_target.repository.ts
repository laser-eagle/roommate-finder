import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { CanonicalHousingTarget } from '../models/canonical_housing_target.js';

@Injectable()
export class CanonicalHousingTargetRepository extends DocumentRepository<CanonicalHousingTarget> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'canonical_housing_target'); }
}
