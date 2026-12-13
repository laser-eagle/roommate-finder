import type { UUID } from 'node:crypto';

export interface PasswordCredential {
  id: number;
  uuid: UUID;
  principal_id: number;
  registration_uuid: UUID;
  password_hash: string;
  changed_at: Date;
  credential_version: number;
}
export type NewPasswordCredential = Omit<PasswordCredential, 'id' | 'uuid'> & Partial<Pick<PasswordCredential, 'id' | 'uuid'>>;
