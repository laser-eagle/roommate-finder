// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface MoveChecklist {
  checklist_id: string;
  household_id: string;
  move_type: string;
  unit_id_ref: string;
  room_id_ref: string | null;
  planned_date: string;
  status: string;
}
export type NewMoveChecklist = Omit<MoveChecklist, 'room_id_ref'> & Partial<Pick<MoveChecklist, 'room_id_ref'>>;
