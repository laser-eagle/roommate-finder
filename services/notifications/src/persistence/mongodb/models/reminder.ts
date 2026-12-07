// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type Reminder = {
  _id: string;
  recipient_account_id_ref: string;
  source_service: string;
  source_resource_id_ref: string;
  source_version: number | Long;
  reminder_kind: string;
  due_at: Date;
  status: string;
  deduplication_key: string;
  schema_version: number | Long;
};
