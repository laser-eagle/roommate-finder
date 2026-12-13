// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type AggregationRun = {
  _id: string;
  metric_version: string;
  window_start: Date;
  window_end: Date;
  started_at: Date;
  completed_at?: Date | null;
  status: string;
  schema_version: number | Long;
};
