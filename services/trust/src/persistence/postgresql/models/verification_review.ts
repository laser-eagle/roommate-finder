// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface VerificationReview {
  review_id: string;
  verification_id: string;
  reviewer_account_id_ref: string;
  outcome: string;
  reason_code: string;
  reviewed_at: Date;
}
export type NewVerificationReview = VerificationReview;
