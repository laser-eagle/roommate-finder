// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ResourceBinding {
  binding_id: string;
  file_version_id_ref: string;
  owner_service: string;
  resource_type: string;
  resource_id_ref: string;
  visibility: string;
  created_at: Date;
  revoked_at: Date | null;
}
export type NewResourceBinding = Omit<ResourceBinding, 'revoked_at'> & Partial<Pick<ResourceBinding, 'revoked_at'>>;
