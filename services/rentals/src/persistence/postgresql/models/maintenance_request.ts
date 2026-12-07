// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface MaintenanceRequest {
  maintenance_id: string;
  resident_account_id_ref: string;
  occupancy_id_ref: string;
  unit_id_ref: string;
  room_id_ref: string | null;
  category: string;
  urgency: string;
  description: string;
  entry_permitted: boolean;
  assigned_staff_membership_id_ref: string | null;
  repair_scheduled_at: Date | null;
  status: string;
  created_at: Date;
}
export type NewMaintenanceRequest = Omit<MaintenanceRequest, 'room_id_ref' | 'assigned_staff_membership_id_ref' | 'repair_scheduled_at'> & Partial<Pick<MaintenanceRequest, 'room_id_ref' | 'assigned_staff_membership_id_ref' | 'repair_scheduled_at'>>;
