// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface VerificationEvidence {
  evidence_id: string;
  verification_id: string;
  file_version_id_ref: string;
  evidence_kind: string;
  submitted_at: Date;
}
export type NewVerificationEvidence = VerificationEvidence;
