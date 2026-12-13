// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface RentalApplication {
  application_id: string;
  listing_id_ref: string;
  listing_version: number;
  submitted_by_account_id_ref: string;
  status: string;
  operation_key: string;
  submitted_at: Date;
  version: number;
}
export type NewRentalApplication = RentalApplication;
