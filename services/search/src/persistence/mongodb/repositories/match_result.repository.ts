import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { MatchResult } from '../models/match_result.js';

@Injectable()
export class MatchResultRepository extends DocumentRepository<MatchResult> {
  constructor(@Inject(getMongoStoreToken('search')) store:MongoStore) { super(store, 'match_result'); }
}
