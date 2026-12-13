// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ProspectStageEvent {
  event_id: string;
  prospect_id: string;
  from_stage: string | null;
  to_stage: string;
  actor_account_id_ref: string | null;
  source_event_id: string;
  occurred_at: Date;
}
export type NewProspectStageEvent = Omit<ProspectStageEvent, 'from_stage' | 'actor_account_id_ref'> & Partial<Pick<ProspectStageEvent, 'from_stage' | 'actor_account_id_ref'>>;
