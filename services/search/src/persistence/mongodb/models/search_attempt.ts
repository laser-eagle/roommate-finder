// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type SearchAttempt = {
  _id: string;
  run_id_ref: string;
  attempt_number: number | Long;
  status: string;
  error_code?: string | null;
  started_at: Date;
  finished_at?: Date | null;
  schema_version: number | Long;
};
