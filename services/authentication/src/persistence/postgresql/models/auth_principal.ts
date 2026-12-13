import type { UUID } from 'node:crypto';

export interface AuthPrincipal {
  id: number;
  uuid: UUID;
  account_uuid: UUID;
  provisioning_status: string;
  failed_login_count: number;
  locked_until: Date | null;
  created_at: Date;
}
export type NewAuthPrincipal = Omit<AuthPrincipal, 'id' | 'uuid' | 'locked_until'> & Partial<Pick<AuthPrincipal, 'id' | 'uuid' | 'locked_until'>>;
