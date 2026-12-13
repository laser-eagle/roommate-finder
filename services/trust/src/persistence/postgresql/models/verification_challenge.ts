// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface VerificationChallenge {
  challenge_id: string;
  verification_id: string;
  method: string;
  token_hash: string;
  failed_attempt_count: number;
  expires_at: Date;
  consumed_at: Date | null;
}
export type NewVerificationChallenge = Omit<VerificationChallenge, 'consumed_at'> & Partial<Pick<VerificationChallenge, 'consumed_at'>>;
