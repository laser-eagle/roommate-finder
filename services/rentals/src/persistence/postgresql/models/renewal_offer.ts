// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface RenewalOffer {
  offer_id: string;
  lease_id: string;
  resulting_lease_id: string | null;
  proposed_start: string;
  proposed_end: string;
  proposed_terms: JsonValue;
  response_deadline: Date;
  status: string;
  offered_at: Date;
}
export type NewRenewalOffer = Omit<RenewalOffer, 'resulting_lease_id'> & Partial<Pick<RenewalOffer, 'resulting_lease_id'>>;
