// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface PaymentAdjustment {
  adjustment_id: string;
  payment_id: string;
  adjustment_type: string;
  amount_minor: string;
  reason: string;
  operation_key: string;
  recorded_at: Date;
}
export type NewPaymentAdjustment = PaymentAdjustment;
