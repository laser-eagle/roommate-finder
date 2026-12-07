// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type Conversation = {
  _id: string;
  kind: "direct" | "group";
  created_by_account_id_ref: string;
  listing_id_ref?: string | null;
  created_at: Date;
  schema_version: number | Long;
  direct_pair_key?: string;
  direct_account_ids?: (string)[];
};
