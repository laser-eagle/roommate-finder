// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface SharedSearchMember {
  member_id: string;
  shared_search_id: string;
  account_id_ref: string;
  role: string;
  status: string;
  preference_snapshot: JsonValue;
  joined_at: Date;
}
export type NewSharedSearchMember = SharedSearchMember;
