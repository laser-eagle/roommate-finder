import type { UUID } from 'node:crypto';
import type { JsonValue } from '@roommate/persistence';

export interface HousingPreference {
  id: number;
  uuid: UUID;
  account_uuid: UUID;
  budget_min_minor: string | null;
  budget_max_minor: string | null;
  currency: string;
  preferred_locations: JsonValue[];
  room_types: JsonValue[];
  essential_amenities: JsonValue[];
  lease_months_min: string | null;
  lease_months_max: string | null;
  move_in_date: string | null;
  schema_version: string;
  version: string;
  created_at: Date;
  updated_at: Date;
}
export type NewHousingPreference = Omit<HousingPreference, 'id' | 'uuid' | 'budget_min_minor' | 'budget_max_minor' | 'lease_months_min' | 'lease_months_max' | 'move_in_date' | 'created_at' | 'updated_at'> & Partial<Pick<HousingPreference, 'id' | 'uuid' | 'budget_min_minor' | 'budget_max_minor' | 'lease_months_min' | 'lease_months_max' | 'move_in_date' | 'created_at' | 'updated_at'>>;
