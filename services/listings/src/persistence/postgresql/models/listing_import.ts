// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ListingImport {
  import_id: string;
  operation_id: string | null;
  source_file_version_id_ref: string;
  format: string;
  status: string;
  uploaded_at: Date;
}
export type NewListingImport = Omit<ListingImport, 'operation_id'> & Partial<Pick<ListingImport, 'operation_id'>>;
