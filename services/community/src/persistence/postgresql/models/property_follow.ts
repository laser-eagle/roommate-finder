// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface PropertyFollow {
  follow_id: string;
  account_id_ref: string;
  property_id_ref: string;
  created_at: Date;
}
export type NewPropertyFollow = PropertyFollow;
