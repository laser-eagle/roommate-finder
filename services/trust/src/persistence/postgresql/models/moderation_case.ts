// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ModerationCase {
  case_id: string;
  target_service: string;
  target_type: string;
  target_id_ref: string;
  status: string;
  opened_at: Date;
}
export type NewModerationCase = ModerationCase;
