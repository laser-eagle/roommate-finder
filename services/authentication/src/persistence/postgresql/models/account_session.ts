import type { UUID } from 'node:crypto';

export interface AccountSession {
  id: number;
  uuid: UUID;
  principal_id: number;
  token_hash: string;
  credential_version: number;
  device_label: string | null;
  created_at: Date;
  last_seen_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}
export type NewAccountSession = Omit<AccountSession, 'id' | 'uuid' | 'device_label' | 'revoked_at'> & Partial<Pick<AccountSession, 'id' | 'uuid' | 'device_label' | 'revoked_at'>>;
