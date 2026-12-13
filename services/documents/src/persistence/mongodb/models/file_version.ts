// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type FileVersion = {
  _id: string;
  file_id_ref: string;
  version_number: number | Long;
  storage_key: string;
  content_hash: string;
  mime_type: string;
  size_bytes: number | Long;
  upload_status: string;
  created_at: Date;
  schema_version: number | Long;
};
