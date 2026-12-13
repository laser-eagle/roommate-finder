// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type NotificationPreference = {
  _id: string;
  account_id_ref: string;
  event_type: string;
  channel: string;
  search_id_ref?: string | null;
  enabled?: boolean;
  frequency?: string;
  minimum_match_score?: number | Long | Decimal128 | null;
  quiet_start_local?: string | null;
  quiet_end_local?: string | null;
  time_zone?: string;
  schema_version: number | Long;
  version: number | Long;
};
