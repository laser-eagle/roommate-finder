// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface VerificationCase {
  verification_id: string;
  verification_type: string;
  subject_type: string;
  subject_id_ref: string;
  requested_by_account_id_ref: string;
  institution: string | null;
  status: string;
  submitted_at: Date;
  expires_at: Date | null;
  version: number;
}
export type NewVerificationCase = Omit<VerificationCase, 'institution' | 'expires_at'> & Partial<Pick<VerificationCase, 'institution' | 'expires_at'>>;
