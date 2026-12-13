// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type SavedSearch = {
  _id: string;
  account_id_ref: string;
  shared_search_id_ref?: string | null;
  name: string;
  target_type: "listing" | "personal_profile";
  created_at: Date;
  updated_at: Date;
  schema_version: number | Long;
  version: number | Long;
  criteria: ({
    criterion_id: string;
    field: string;
    operator: string;
    value: Record<string, JsonValue> | (JsonValue)[] | string | boolean | number | Long | Decimal128 | null;
    priority: "required" | "preferred";
    weight?: number | Long | Decimal128 | null;
  })[];
  schedule?: {
    local_run_time: string;
    time_zone: string;
    paused: boolean;
    next_run_at?: Date | null;
  };
};
