// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface AnnouncementRecipient {
  announcement_id: string;
  account_id_ref: string;
  occupancy_id_ref: string;
  read_at: Date | null;
}
export type NewAnnouncementRecipient = Omit<AnnouncementRecipient, 'read_at'> & Partial<Pick<AnnouncementRecipient, 'read_at'>>;
