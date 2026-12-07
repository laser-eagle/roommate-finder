// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ExpenseShare {
  expense_id: string;
  member_id: string;
  share_minor: string;
  household_id: string;
}
export type NewExpenseShare = ExpenseShare;
