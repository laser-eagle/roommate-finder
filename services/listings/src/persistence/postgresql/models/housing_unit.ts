// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface HousingUnit {
  unit_id: string;
  property_id: string;
  building_id: string | null;
  unit_label: string;
  occupancy_status: string;
  available_on: string | null;
  version: number;
}
export type NewHousingUnit = Omit<HousingUnit, 'building_id' | 'available_on'> & Partial<Pick<HousingUnit, 'building_id' | 'available_on'>>;
