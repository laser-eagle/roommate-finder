import { MongoStore } from '@roommate/persistence';
import { AnalyticsEventRepository } from './mongodb/repositories/analytics_event.repository.js';
import { SourceCheckpointRepository } from './mongodb/repositories/source_checkpoint.repository.js';
import { AggregationRunRepository } from './mongodb/repositories/aggregation_run.repository.js';
import { MetricBucketRepository } from './mongodb/repositories/metric_bucket.repository.js';

export function createAnalyticsMongo(store:MongoStore) {
  return {
    analytics_event:new AnalyticsEventRepository(store),
    source_checkpoint:new SourceCheckpointRepository(store),
    aggregation_run:new AggregationRunRepository(store),
    metric_bucket:new MetricBucketRepository(store),
  };
}
