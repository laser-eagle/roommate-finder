import type { UUID } from 'node:crypto';

export interface RecoveryRequest {
  id: number;
  uuid: UUID;
  principal_id: number;
  token_hash: string;
  status: string;
  failed_attempt_count: number;
  created_at: Date;
  expires_at: Date;
  consumed_at: Date | null;
}
export type NewRecoveryRequest = Omit<RecoveryRequest, 'id' | 'uuid' | 'consumed_at'> & Partial<Pick<RecoveryRequest, 'id' | 'uuid' | 'consumed_at'>>;
