// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Announcement {
  announcement_id: string;
  property_id_ref: string;
  building_id_ref: string | null;
  author_account_id_ref: string;
  title: string;
  body: string;
  published_at: Date;
}
export type NewAnnouncement = Omit<Announcement, 'building_id_ref'> & Partial<Pick<Announcement, 'building_id_ref'>>;
