// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface SharedSearch {
  shared_search_id: string;
  owner_account_id_ref: string;
  search_id_ref: string | null;
  name: string;
  created_at: Date;
}
export type NewSharedSearch = Omit<SharedSearch, 'search_id_ref'> & Partial<Pick<SharedSearch, 'search_id_ref'>>;
