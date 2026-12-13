import type { UUID } from 'node:crypto';

export interface RegistrationRequest {
  id: number;
  uuid: UUID;
  idempotency_key: string;
  normalized_email: string;
  payload_hash: string;
  email_uuid: UUID;
  status: string;
  account_uuid: UUID;
  created_at: Date;
  expires_at: Date;
  completed_at: Date | null;
}
export type NewRegistrationRequest = Omit<RegistrationRequest, 'id' | 'uuid' | 'completed_at'> & Partial<Pick<RegistrationRequest, 'id' | 'uuid' | 'completed_at'>>;
