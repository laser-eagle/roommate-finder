// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ListingOperation {
  operation_id: string;
  actor_account_id_ref: string;
  operation_kind: string;
  operation_key: string;
  status: string;
  started_at: Date;
  completed_at: Date | null;
}
export type NewListingOperation = Omit<ListingOperation, 'completed_at'> & Partial<Pick<ListingOperation, 'completed_at'>>;
