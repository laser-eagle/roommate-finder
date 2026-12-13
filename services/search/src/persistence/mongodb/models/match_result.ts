// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type MatchResult = {
  _id: string;
  run_id_ref: string;
  target_type: "listing" | "personal_profile";
  target_id_ref: string;
  source_versions: Record<string, JsonValue>;
  change_kind: string;
  change_key: string;
  evaluation_version: string;
  required_criteria_met: boolean;
  score?: number | Long | Decimal128 | null;
  explanation: Record<string, JsonValue>;
  evaluated_at: Date;
  schema_version: number | Long;
};
