// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface CommunityGroup {
  group_id: string;
  created_by_account_id_ref: string;
  name: string;
  visibility: string;
  group_type: string;
  location: string | null;
  created_at: Date;
}
export type NewCommunityGroup = Omit<CommunityGroup, 'location'> & Partial<Pick<CommunityGroup, 'location'>>;
