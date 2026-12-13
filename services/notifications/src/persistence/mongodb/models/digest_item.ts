// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type DigestItem = {
  _id: string;
  digest_id_ref: string;
  notification_id_ref: string;
  schema_version: number | Long;
};
