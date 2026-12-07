// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ApplicationApplicant {
  application_id: string;
  account_id_ref: string;
  snapshot_id_ref: string;
  participation_role: string;
  consented_at: Date;
}
export type NewApplicationApplicant = ApplicationApplicant;
