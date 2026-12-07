// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Household {
  household_id: string;
  created_by_account_id_ref: string;
  name: string;
  status: string;
  currency: string;
  unit_id_ref: string | null;
  created_at: Date;
}
export type NewHousehold = Omit<Household, 'unit_id_ref'> & Partial<Pick<Household, 'unit_id_ref'>>;
