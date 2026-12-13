// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Receipt {
  receipt_id: string;
  payment_id: string;
  receipt_number: string;
  issued_at: Date;
  file_version_id_ref: string | null;
}
export type NewReceipt = Omit<Receipt, 'file_version_id_ref'> & Partial<Pick<Receipt, 'file_version_id_ref'>>;
