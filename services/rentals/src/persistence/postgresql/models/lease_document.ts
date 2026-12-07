// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface LeaseDocument {
  lease_document_id: string;
  lease_id: string;
  file_version_id_ref: string;
  binding_id_ref: string;
  document_kind: string;
  attached_at: Date;
}
export type NewLeaseDocument = LeaseDocument;
