// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type SubmissionSnapshot = {
  _id: string;
  profile_id_ref: string;
  profile_version: number | Long;
  account_id_ref: string;
  application_id_ref: string;
  submitted_content: Record<string, JsonValue>;
  captured_at: Date;
  schema_version: number | Long;
};
