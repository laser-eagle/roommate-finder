// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type DeliveryAttempt = {
  _id: string;
  delivery_id_ref: string;
  attempt_number: number | Long;
  status: string;
  error_code?: string | null;
  attempted_at: Date;
  schema_version: number | Long;
};
