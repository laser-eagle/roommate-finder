// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type PostReaction = {
  _id: string;
  post_id_ref: string;
  account_id_ref: string;
  reaction_type: string;
  schema_version: number | Long;
};
