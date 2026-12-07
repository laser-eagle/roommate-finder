// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface TaskAssignee {
  task_id: string;
  member_id: string;
  household_id: string;
}
export type NewTaskAssignee = TaskAssignee;
