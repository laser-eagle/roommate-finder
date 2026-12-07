// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ApplicationReview {
  review_id: string;
  application_id: string;
  reviewer_account_id_ref: string;
  outcome: string;
  feedback: string;
  reviewed_at: Date;
}
export type NewApplicationReview = ApplicationReview;
