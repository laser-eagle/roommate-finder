// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ProspectNote {
  note_id: string;
  prospect_id: string;
  author_account_id_ref: string;
  body: string;
  created_at: Date;
}
export type NewProspectNote = ProspectNote;
