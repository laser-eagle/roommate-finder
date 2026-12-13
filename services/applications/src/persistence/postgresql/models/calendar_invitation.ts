// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface CalendarInvitation {
  invitation_id: string;
  appointment_id: string;
  attendee_id: string;
  calendar_uid: string;
  sequence: number;
  status: string;
  updated_at: Date;
}
export type NewCalendarInvitation = CalendarInvitation;
