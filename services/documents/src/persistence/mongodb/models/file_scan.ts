// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type FileScan = {
  _id: string;
  file_version_id_ref: string;
  scanner_version: string;
  outcome: string;
  checked_at: Date;
  schema_version: number | Long;
};
