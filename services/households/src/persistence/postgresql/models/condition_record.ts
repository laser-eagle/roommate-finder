// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ConditionRecord {
  condition_id: string;
  checklist_id: string;
  observed_by_member_id: string;
  description: string;
  meter_readings: JsonValue;
  observed_at: Date;
  household_id: string;
}
export type NewConditionRecord = ConditionRecord;
