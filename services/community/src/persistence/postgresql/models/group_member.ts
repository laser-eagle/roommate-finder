// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface GroupMember {
  group_id: string;
  account_id_ref: string;
  membership_role: string;
  status: string;
  joined_at: Date;
}
export type NewGroupMember = GroupMember;
