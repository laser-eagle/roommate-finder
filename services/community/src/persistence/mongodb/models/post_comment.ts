// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type PostComment = {
  _id: string;
  post_id_ref: string;
  author_account_id_ref: string;
  body: string;
  created_at: Date;
  schema_version: number | Long;
};
