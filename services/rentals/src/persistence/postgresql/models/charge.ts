// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Charge {
  charge_id: string;
  lease_id: string;
  liable_party_id: string;
  charge_kind: string;
  amount_minor: string;
  currency: string;
  due_on: string;
  status: string;
  operation_key: string;
  ledger_revision: number;
}
export type NewCharge = Omit<Charge, 'ledger_revision'> & Partial<Pick<Charge, 'ledger_revision'>>;
