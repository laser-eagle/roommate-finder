// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface FileAccessEvent {
  access_event_id: string;
  binding_id: string;
  grant_id: string | null;
  actor_account_id_ref: string | null;
  action: string;
  outcome: string;
  occurred_at: Date;
}
export type NewFileAccessEvent = Omit<FileAccessEvent, 'grant_id' | 'actor_account_id_ref'> & Partial<Pick<FileAccessEvent, 'grant_id' | 'actor_account_id_ref'>>;
