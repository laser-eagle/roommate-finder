// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ApplicationStatusEvent {
  event_id: string;
  application_id: string;
  actor_account_id_ref: string;
  from_status: string | null;
  to_status: string;
  reason: string | null;
  occurred_at: Date;
}
export type NewApplicationStatusEvent = Omit<ApplicationStatusEvent, 'from_status' | 'reason'> & Partial<Pick<ApplicationStatusEvent, 'from_status' | 'reason'>>;
