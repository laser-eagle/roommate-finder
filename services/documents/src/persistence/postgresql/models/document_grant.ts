// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface DocumentGrant {
  grant_id: string;
  binding_id: string;
  recipient_account_id_ref: string;
  granted_by_account_id_ref: string;
  permission: string;
  granted_at: Date;
  expires_at: Date | null;
  revoked_at: Date | null;
}
export type NewDocumentGrant = Omit<DocumentGrant, 'expires_at' | 'revoked_at'> & Partial<Pick<DocumentGrant, 'expires_at' | 'revoked_at'>>;
