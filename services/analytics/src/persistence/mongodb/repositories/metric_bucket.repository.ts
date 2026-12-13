import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { MetricBucket } from '../models/metric_bucket.js';

@Injectable()
export class MetricBucketRepository extends DocumentRepository<MetricBucket> {
  constructor(@Inject(getMongoStoreToken('analytics')) store:MongoStore) { super(store, 'metric_bucket'); }
}
