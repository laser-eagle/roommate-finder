// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ShortlistComment {
  comment_id: string;
  item_id: string;
  author_member_id: string;
  body: string;
  created_at: Date;
  shared_search_id: string;
}
export type NewShortlistComment = ShortlistComment;
