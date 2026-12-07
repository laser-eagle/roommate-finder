// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type CommuteEstimate = {
  _id: string;
  destination_id_ref: string;
  destination_version: number | Long;
  listing_id_ref: string;
  listing_location_version: number | Long;
  travel_mode: string;
  routing_data_version: string;
  duration_seconds?: number | Long | null;
  distance_meters?: number | Long | null;
  estimate_kind: "route" | "straight_line";
  computed_at: Date;
  expires_at: Date;
  schema_version: number | Long;
};
