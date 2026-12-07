// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ModerationAppeal {
  appeal_id: string;
  action_id: string;
  appellant_account_id_ref: string;
  reason: string;
  status: string;
  reviewer_account_id_ref: string | null;
  outcome: string | null;
  submitted_at: Date;
  reviewed_at: Date | null;
}
export type NewModerationAppeal = Omit<ModerationAppeal, 'reviewer_account_id_ref' | 'outcome' | 'reviewed_at'> & Partial<Pick<ModerationAppeal, 'reviewer_account_id_ref' | 'outcome' | 'reviewed_at'>>;
