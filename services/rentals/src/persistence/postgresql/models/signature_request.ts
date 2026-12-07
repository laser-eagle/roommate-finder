// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface SignatureRequest {
  signature_id: string;
  lease_document_id: string;
  party_id: string;
  method: string;
  status: string;
  external_reference: string | null;
  signed_file_version_id_ref: string | null;
  signed_at: Date | null;
  lease_id: string;
}
export type NewSignatureRequest = Omit<SignatureRequest, 'external_reference' | 'signed_file_version_id_ref' | 'signed_at'> & Partial<Pick<SignatureRequest, 'external_reference' | 'signed_file_version_id_ref' | 'signed_at'>>;
