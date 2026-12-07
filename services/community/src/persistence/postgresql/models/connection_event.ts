// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ConnectionEvent {
  event_id: string;
  connection_id: string;
  actor_account_id_ref: string;
  event_type: string;
  occurred_at: Date;
}
export type NewConnectionEvent = ConnectionEvent;
