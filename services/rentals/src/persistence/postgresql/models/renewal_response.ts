// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface RenewalResponse {
  response_id: string;
  offer_id: string;
  responding_party_id: string;
  response: string;
  counter_terms: JsonValue | null;
  responded_at: Date;
  lease_id: string;
}
export type NewRenewalResponse = Omit<RenewalResponse, 'counter_terms'> & Partial<Pick<RenewalResponse, 'counter_terms'>>;
