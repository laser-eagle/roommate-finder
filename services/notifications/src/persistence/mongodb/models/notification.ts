// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type Notification = {
  _id: string;
  event_id: string;
  recipient_key: string;
  recipient_account_id_ref?: string | null;
  notification_kind: string;
  title: string;
  body: string;
  resource_reference: Record<string, JsonValue>;
  created_at: Date;
  read_at?: Date | null;
  schema_version: number | Long;
};
