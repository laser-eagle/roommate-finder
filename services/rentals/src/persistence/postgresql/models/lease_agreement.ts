// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface LeaseAgreement {
  lease_id: string;
  application_id_ref: string;
  listing_id_ref: string;
  unit_id_ref: string;
  room_id_ref: string | null;
  organization_id_ref: string | null;
  created_by_account_id_ref: string;
  starts_on: string;
  ends_on: string;
  agreed_terms: JsonValue;
  status: string;
  version: number;
}
export type NewLeaseAgreement = Omit<LeaseAgreement, 'room_id_ref' | 'organization_id_ref'> & Partial<Pick<LeaseAgreement, 'room_id_ref' | 'organization_id_ref'>>;
