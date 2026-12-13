// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type Post = {
  _id: string;
  author_account_id_ref: string;
  group_id_ref?: string | null;
  shared_post_id_ref?: string | null;
  listing_id_ref?: string | null;
  audience: string;
  body: string;
  visibility_status: string;
  created_at: Date;
  schema_version: number | Long;
  version: number | Long;
  attachments: ({
    attachment_id: string;
    file_version_id_ref: string;
    caption: string;
  })[];
};
