// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Building {
  building_id: string;
  property_id: string;
  name: string;
}
export type NewBuilding = Building;
