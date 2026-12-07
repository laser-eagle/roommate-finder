// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ShortlistItem {
  item_id: string;
  shared_search_id: string;
  listing_id_ref: string;
  added_by_member_id: string;
  added_at: Date;
}
export type NewShortlistItem = ShortlistItem;
