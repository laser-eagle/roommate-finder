// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type Digest = {
  _id: string;
  recipient_key: string;
  channel: string;
  window_start: Date;
  window_end: Date;
  status: string;
  schema_version: number | Long;
};
