// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface TourAppointment {
  appointment_id: string;
  slot_id: string;
  prospect_id: string | null;
  requested_by_account_id_ref: string;
  operation_key: string;
  status: string;
  version: number;
  listing_id_ref: string;
}
export type NewTourAppointment = Omit<TourAppointment, 'prospect_id'> & Partial<Pick<TourAppointment, 'prospect_id'>>;
