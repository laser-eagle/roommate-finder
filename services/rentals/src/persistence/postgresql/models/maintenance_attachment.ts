// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface MaintenanceAttachment {
  attachment_id: string;
  maintenance_id: string;
  file_version_id_ref: string;
}
export type NewMaintenanceAttachment = MaintenanceAttachment;
