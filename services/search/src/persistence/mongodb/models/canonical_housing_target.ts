// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type CanonicalHousingTarget = {
  _id: string;
  unit_id_ref: string;
  room_id_ref?: string | null;
  resolution_method: string;
  version: number | Long;
  schema_version: number | Long;
};
