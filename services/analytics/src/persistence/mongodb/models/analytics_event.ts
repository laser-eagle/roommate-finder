// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type AnalyticsEvent = {
  _id: string;
  source_service: string;
  source_event_id: string;
  event_type: string;
  resource_id_ref?: string | null;
  actor_account_id_ref?: string | null;
  occurred_at: Date;
  received_at: Date;
  dimensions: Record<string, JsonValue>;
  measurements: Record<string, JsonValue>;
  schema_version: number | Long;
};
