// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type FileAsset = {
  _id: string;
  owner_account_id_ref: string;
  purpose: string;
  display_name: string;
  status: string;
  created_at: Date;
  schema_version: number | Long;
};
