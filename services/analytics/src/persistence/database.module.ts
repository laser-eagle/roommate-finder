import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { AnalyticsRepositories } from './repositories.js';
import { AnalyticsEventRepository } from './mongodb/repositories/analytics_event.repository.js';
import { SourceCheckpointRepository } from './mongodb/repositories/source_checkpoint.repository.js';
import { AggregationRunRepository } from './mongodb/repositories/aggregation_run.repository.js';
import { MetricBucketRepository } from './mongodb/repositories/metric_bucket.repository.js';
export { AnalyticsRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'analytics', directory:new URL('./', import.meta.url), stores:['mongodb'] }, env),
      ],
      providers:[AnalyticsEventRepository, SourceCheckpointRepository, AggregationRunRepository, MetricBucketRepository, AnalyticsRepositories],
      exports:[AnalyticsEventRepository, SourceCheckpointRepository, AggregationRunRepository, MetricBucketRepository, AnalyticsRepositories],
    };
  }
}
