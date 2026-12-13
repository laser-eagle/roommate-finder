// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type MetricBucket = {
  _id: string;
  aggregation_run_id_ref: string;
  metric_name: string;
  metric_version: string;
  dimensions_key: string;
  window_start: Date;
  window_end: Date;
  value: number | Long | Decimal128;
  sample_count: number | Long;
  revision: number | Long;
  schema_version: number | Long;
};
