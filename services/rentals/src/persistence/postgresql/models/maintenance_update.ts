// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface MaintenanceUpdate {
  update_id: string;
  maintenance_id: string;
  author_account_id_ref: string;
  body: string;
  previous_status: string;
  new_status: string;
  created_at: Date;
}
export type NewMaintenanceUpdate = MaintenanceUpdate;
