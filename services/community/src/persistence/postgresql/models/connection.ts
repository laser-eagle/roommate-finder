// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Connection {
  connection_id: string;
  account_a_id_ref: string;
  account_b_id_ref: string;
  requested_by_account_id_ref: string;
  status: string;
  requested_at: Date;
  accepted_at: Date | null;
  version: number;
}
export type NewConnection = Omit<Connection, 'accepted_at'> & Partial<Pick<Connection, 'accepted_at'>>;
