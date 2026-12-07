// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type ListingRevision = {
  _id: string;
  listing_id_ref: string;
  listing_version: number | Long;
  changed_fields: (Record<string, JsonValue> | (JsonValue)[] | string | boolean | number | Long | Decimal128 | null)[];
  snapshot: Record<string, JsonValue>;
  changed_at: Date;
  schema_version: number | Long;
};
