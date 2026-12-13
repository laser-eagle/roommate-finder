import type { UUID } from 'node:crypto';
import type { JsonValue } from '@roommate/persistence';

export interface SavedProfile {
  owner_account_uuid: UUID;
  subject_account_uuid: UUID;
  private_note: string | null;
  labels: JsonValue[];
  saved_at: Date;
}
export type NewSavedProfile = Omit<SavedProfile, 'private_note'> & Partial<Pick<SavedProfile, 'private_note'>>;
