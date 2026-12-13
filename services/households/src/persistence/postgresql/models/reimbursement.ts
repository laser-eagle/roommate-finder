// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Reimbursement {
  reimbursement_id: string;
  household_id: string;
  from_member_id: string;
  to_member_id: string;
  amount_minor: string;
  currency: string;
  operation_key: string;
  status: string;
  paid_at: Date;
}
export type NewReimbursement = Reimbursement;
