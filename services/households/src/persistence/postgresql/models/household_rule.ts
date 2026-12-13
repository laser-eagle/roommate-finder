// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface HouseholdRule {
  rule_id: string;
  household_id: string;
  author_member_id: string;
  title: string;
  description: string;
  version: number;
}
export type NewHouseholdRule = HouseholdRule;
