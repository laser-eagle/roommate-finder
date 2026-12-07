// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Prospect {
  prospect_id: string;
  listing_id_ref: string;
  renter_account_id_ref: string;
  assigned_staff_membership_id_ref: string | null;
  application_id: string | null;
  stage: string;
  created_at: Date;
}
export type NewProspect = Omit<Prospect, 'assigned_staff_membership_id_ref' | 'application_id'> & Partial<Pick<Prospect, 'assigned_staff_membership_id_ref' | 'application_id'>>;
