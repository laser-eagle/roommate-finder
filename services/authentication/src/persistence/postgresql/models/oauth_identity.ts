import type { UUID } from 'node:crypto';

export interface OAuthIdentity {
  id: number;
  uuid: UUID;
  principal_id: number;
  registration_uuid: UUID;
  provider: 'google';
  subject: string;
  created_at: Date;
}
