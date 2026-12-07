// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type SearchDestination = {
  _id: string;
  search_id_ref: string;
  label: string;
  latitude: number | Long | Decimal128;
  longitude: number | Long | Decimal128;
  travel_mode: string;
  maximum_seconds?: number | Long | null;
  schema_version: number | Long;
  version: number | Long;
};
