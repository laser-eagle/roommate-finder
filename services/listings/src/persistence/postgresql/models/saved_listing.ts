// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface SavedListing {
  saved_listing_id: string;
  account_id_ref: string;
  listing_id_ref: string;
  favorite: boolean;
  private_note: string | null;
  labels: JsonValue;
  saved_at: Date;
}
export type NewSavedListing = Omit<SavedListing, 'private_note'> & Partial<Pick<SavedListing, 'private_note'>>;
