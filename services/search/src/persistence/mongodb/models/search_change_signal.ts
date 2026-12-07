// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type SearchChangeSignal = {
  _id: string;
  listing_id_ref: string;
  search_id_ref: string;
  change_kind: string;
  relevant_source_version: number | Long;
  change_key: string;
  detected_at: Date;
  schema_version: number | Long;
};
