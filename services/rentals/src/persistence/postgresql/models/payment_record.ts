// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface PaymentRecord {
  payment_id: string;
  lease_id: string;
  payer_account_id_ref: string;
  recipient_party_id: string;
  amount_minor: string;
  currency: string;
  method: string;
  status: string;
  paid_at: Date;
  operation_key: string;
  ledger_revision: number;
}
export type NewPaymentRecord = Omit<PaymentRecord, 'ledger_revision'> & Partial<Pick<PaymentRecord, 'ledger_revision'>>;
