// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type DeliverySecret = {
  _id: string;
  delivery_id_ref: string;
  encrypted_payload: string;
  expires_at: Date;
  schema_version: number | Long;
};
