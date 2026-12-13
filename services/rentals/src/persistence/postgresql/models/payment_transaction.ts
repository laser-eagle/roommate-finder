// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface PaymentTransaction {
  transaction_id: string;
  payment_id: string;
  provider: string;
  provider_reference: string | null;
  operation_key: string;
  status: string;
  updated_at: Date;
}
export type NewPaymentTransaction = Omit<PaymentTransaction, 'provider_reference'> & Partial<Pick<PaymentTransaction, 'provider_reference'>>;
