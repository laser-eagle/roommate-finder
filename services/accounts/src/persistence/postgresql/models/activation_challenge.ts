import type { UUID } from 'node:crypto';

export interface ActivationChallenge {
  id: number;
  uuid: UUID;
  registration_id: number;
  method: string;
  token_hash: string;
  failed_attempt_count: number;
  created_at: Date;
  expires_at: Date;
  sent_at: Date | null;
  consumed_at: Date | null;
}
export type NewActivationChallenge = Omit<ActivationChallenge, 'id' | 'uuid' | 'sent_at' | 'consumed_at'> & Partial<Pick<ActivationChallenge, 'id' | 'uuid' | 'sent_at' | 'consumed_at'>>;
