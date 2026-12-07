// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface LeaseParty {
  party_id: string;
  lease_id: string;
  account_id_ref: string;
  party_role: string;
  joined_at: Date;
}
export type NewLeaseParty = LeaseParty;
