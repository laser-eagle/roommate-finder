// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface TourSlot {
  slot_id: string;
  listing_id_ref: string;
  host_account_id_ref: string;
  starts_at: Date;
  ends_at: Date;
  capacity: number;
  tour_type: string;
  status: string;
}
export type NewTourSlot = TourSlot;
