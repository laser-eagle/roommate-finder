// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface OccupancyRecord {
  occupancy_id: string;
  unit_id: string;
  room_id: string | null;
  resident_account_id_ref: string;
  household_id_ref: string | null;
  lease_id_ref: string | null;
  move_in_date: string;
  notice_given_on: string | null;
  move_out_date: string | null;
}
export type NewOccupancyRecord = Omit<OccupancyRecord, 'room_id' | 'household_id_ref' | 'lease_id_ref' | 'notice_given_on' | 'move_out_date'> & Partial<Pick<OccupancyRecord, 'room_id' | 'household_id_ref' | 'lease_id_ref' | 'notice_given_on' | 'move_out_date'>>;
