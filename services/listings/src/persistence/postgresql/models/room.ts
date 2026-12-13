// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Room {
  room_id: string;
  unit_id: string;
  room_label: string;
  occupancy_status: string;
  available_on: string | null;
  version: number;
}
export type NewRoom = Omit<Room, 'available_on'> & Partial<Pick<Room, 'available_on'>>;
