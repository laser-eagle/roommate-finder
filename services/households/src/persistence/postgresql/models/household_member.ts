// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface HouseholdMember {
  member_id: string;
  household_id: string;
  account_id_ref: string;
  role: string;
  status: string;
  joined_at: Date;
  left_at: Date | null;
}
export type NewHouseholdMember = Omit<HouseholdMember, 'left_at'> & Partial<Pick<HouseholdMember, 'left_at'>>;
