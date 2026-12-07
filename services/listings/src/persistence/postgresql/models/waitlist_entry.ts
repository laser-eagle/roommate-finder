// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface WaitlistEntry {
  waitlist_id: string;
  property_id: string;
  unit_id: string | null;
  room_id: string | null;
  applicant_account_id_ref: string;
  status: string;
  priority: number;
  requested_at: Date;
}
export type NewWaitlistEntry = Omit<WaitlistEntry, 'unit_id' | 'room_id'> & Partial<Pick<WaitlistEntry, 'unit_id' | 'room_id'>>;
