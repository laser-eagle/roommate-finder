// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type MessageReceipt = {
  _id: string;
  message_id_ref: string;
  member_id_ref: string;
  delivered_at?: Date | null;
  read_at?: Date | null;
  schema_version: number | Long;
};
