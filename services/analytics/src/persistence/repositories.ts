import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { AnalyticsEventRepository } from './mongodb/repositories/analytics_event.repository.js';
import { SourceCheckpointRepository } from './mongodb/repositories/source_checkpoint.repository.js';
import { AggregationRunRepository } from './mongodb/repositories/aggregation_run.repository.js';
import { MetricBucketRepository } from './mongodb/repositories/metric_bucket.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { createAnalyticsMongo } from './repository-factories.js';

export interface AnalyticsMongo {
  readonly analytics_event:AnalyticsEventRepository;
  readonly source_checkpoint:SourceCheckpointRepository;
  readonly aggregation_run:AggregationRunRepository;
  readonly metric_bucket:MetricBucketRepository;
}

@Injectable()
export class AnalyticsRepositories {
  readonly service = 'analytics' as const;
  readonly mongodb:Transactional<AnalyticsMongo>;
  constructor(
    @Inject(getConnectionsToken('analytics')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('analytics')) store:MongoStore,
    mongo_analytics_event:AnalyticsEventRepository,
    mongo_source_checkpoint:SourceCheckpointRepository,
    mongo_aggregation_run:AggregationRunRepository,
    mongo_metric_bucket:MetricBucketRepository,
  ) {
    this.mongodb = Object.freeze({
      analytics_event:mongo_analytics_event,
      source_checkpoint:mongo_source_checkpoint,
      aggregation_run:mongo_aggregation_run,
      metric_bucket:mongo_metric_bucket,
      transaction:<Result>(work:(repositories:AnalyticsMongo) => Promise<Result>) => store.transaction(createAnalyticsMongo, work),
    });
  }
  close():Promise<void> { return this.connections.close(); }
}
