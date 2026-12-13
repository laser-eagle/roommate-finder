// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type SearchRun = {
  _id: string;
  search_id_ref?: string | null;
  account_id_ref?: string | null;
  occurrence_key: string;
  trigger_type: string;
  search_version?: number | Long | null;
  criteria_snapshot: Record<string, JsonValue>;
  scheduled_for?: Date | null;
  status: string;
  completed_at?: Date | null;
  schema_version: number | Long;
};
