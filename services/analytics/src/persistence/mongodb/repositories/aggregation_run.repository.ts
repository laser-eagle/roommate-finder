import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { AggregationRun } from '../models/aggregation_run.js';

@Injectable()
export class AggregationRunRepository extends DocumentRepository<AggregationRun> {
  constructor(@Inject(getMongoStoreToken('analytics')) store:MongoStore) { super(store, 'aggregation_run'); }
}
