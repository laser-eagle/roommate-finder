// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface FollowUpTask {
  task_id: string;
  prospect_id: string;
  assigned_staff_membership_id_ref: string;
  description: string;
  due_at: Date;
  status: string;
}
export type NewFollowUpTask = FollowUpTask;
