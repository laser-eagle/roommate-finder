// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface HouseholdTask {
  task_id: string;
  household_id: string;
  created_by_member_id: string;
  title: string;
  due_at: Date | null;
  status: string;
  completed_at: Date | null;
}
export type NewHouseholdTask = Omit<HouseholdTask, 'due_at' | 'completed_at'> & Partial<Pick<HouseholdTask, 'due_at' | 'completed_at'>>;
