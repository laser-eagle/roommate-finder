// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ShortlistVote {
  item_id: string;
  member_id: string;
  vote_value: number;
  updated_at: Date;
  shared_search_id: string;
}
export type NewShortlistVote = ShortlistVote;
