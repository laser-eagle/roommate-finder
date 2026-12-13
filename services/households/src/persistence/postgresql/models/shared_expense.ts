// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface SharedExpense {
  expense_id: string;
  household_id: string;
  payer_member_id: string;
  description: string;
  amount_minor: string;
  currency: string;
  operation_key: string;
  rental_charge_id_ref: string | null;
  incurred_at: Date;
  status: string;
  ledger_revision: number;
}
export type NewSharedExpense = Omit<SharedExpense, 'rental_charge_id_ref' | 'ledger_revision'> & Partial<Pick<SharedExpense, 'rental_charge_id_ref' | 'ledger_revision'>>;
