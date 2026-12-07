// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ModerationAction {
  action_id: string;
  case_id: string;
  moderator_account_id_ref: string;
  action_type: string;
  reason: string;
  created_at: Date;
  expires_at: Date | null;
  version: number;
}
export type NewModerationAction = Omit<ModerationAction, 'expires_at'> & Partial<Pick<ModerationAction, 'expires_at'>>;
