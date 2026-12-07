// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type Delivery = {
  _id: string;
  notification_id_ref: string;
  endpoint_id_ref?: string | null;
  channel: string;
  status: string;
  scheduled_at: Date;
  acknowledged_at?: Date | null;
  schema_version: number | Long;
};
