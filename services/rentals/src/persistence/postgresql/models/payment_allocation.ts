// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface PaymentAllocation {
  allocation_id: string;
  payment_id: string;
  charge_id: string;
  adjustment_id: string | null;
  reverses_allocation_id: string | null;
  amount_minor: string;
  recorded_at: Date;
  lease_id: string;
  currency: string;
}
export type NewPaymentAllocation = Omit<PaymentAllocation, 'adjustment_id' | 'reverses_allocation_id'> & Partial<Pick<PaymentAllocation, 'adjustment_id' | 'reverses_allocation_id'>>;
