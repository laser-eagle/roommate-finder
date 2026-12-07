// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ApplicationDocument {
  application_document_id: string;
  application_id: string;
  applicant_account_id_ref: string;
  file_version_id_ref: string;
  binding_id_ref: string;
  document_kind: string;
}
export type NewApplicationDocument = ApplicationDocument;
