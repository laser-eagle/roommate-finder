// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type SourceCheckpoint = {
  _id: string;
  consumed_position: string;
  updated_at: Date;
  schema_version: number | Long;
};
