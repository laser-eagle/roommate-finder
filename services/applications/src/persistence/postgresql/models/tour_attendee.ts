// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface TourAttendee {
  attendee_id: string;
  appointment_id: string;
  account_id_ref: string;
  response_status: string;
}
export type NewTourAttendee = TourAttendee;
