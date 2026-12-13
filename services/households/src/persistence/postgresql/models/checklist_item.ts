// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ChecklistItem {
  item_id: string;
  checklist_id: string;
  assigned_member_id: string | null;
  description: string;
  due_at: Date | null;
  status: string;
  completed_at: Date | null;
  household_id: string;
}
export type NewChecklistItem = Omit<ChecklistItem, 'assigned_member_id' | 'due_at' | 'completed_at'> & Partial<Pick<ChecklistItem, 'assigned_member_id' | 'due_at' | 'completed_at'>>;
