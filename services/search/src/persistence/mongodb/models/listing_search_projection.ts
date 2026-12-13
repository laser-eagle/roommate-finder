// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type ListingSearchProjection = {
  _id: string;
  canonical_target_id_ref?: string | null;
  source_version: number | Long;
  publication_status: string;
  location: {
    point?: {
      type: "Point";
      coordinates: (number | Long | Decimal128)[];
    };
  };
  searchable_attributes: Record<string, JsonValue>;
  costs: (Record<string, JsonValue> | (JsonValue)[] | string | boolean | number | Long | Decimal128 | null)[];
  available_on?: string | null;
  indexed_at: Date;
  schema_version: number | Long;
};
