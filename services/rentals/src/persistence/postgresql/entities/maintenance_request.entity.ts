import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { MaintenanceRequest } from '../models/maintenance_request.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<MaintenanceRequest> = {
  name: "MaintenanceRequest",
  tableName: "maintenance_request",
  schema: "rentals",
  columns: {
    maintenance_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "maintenance_request_pkey"},
    resident_account_id_ref: {"type": "uuid", "nullable": false},
    occupancy_id_ref: {"type": "uuid", "nullable": false},
    unit_id_ref: {"type": "uuid", "nullable": false},
    room_id_ref: {"type": "uuid", "nullable": true},
    category: {"type": "text", "nullable": false},
    urgency: {"type": "text", "nullable": false},
    description: {"type": "text", "nullable": false},
    entry_permitted: {"type": "boolean", "nullable": false},
    assigned_staff_membership_id_ref: {"type": "uuid", "nullable": true},
    repair_scheduled_at: {"type": "timestamp with time zone", "nullable": true},
    status: {"type": "text", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "maintenance_request_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "maintenance_request_status_check1", "expression": "(status = ANY (ARRAY['open'::text, 'in_progress'::text, 'resolved'::text, 'closed'::text]))"},
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "maintenance_request_resident_account_id_ref_idx", "columns": ["resident_account_id_ref"], "unique": false},
    {"name": "maintenance_request_occupancy_id_ref_idx", "columns": ["occupancy_id_ref"], "unique": false},
    {"name": "maintenance_request_unit_id_ref_idx", "columns": ["unit_id_ref"], "unique": false},
    {"name": "maintenance_request_room_id_ref_idx", "columns": ["room_id_ref"], "unique": false},
    {"name": "maintenance_request_assigned_staff_membership_id_ref_idx", "columns": ["assigned_staff_membership_id_ref"], "unique": false},
  ],
};

export const MaintenanceRequestEntity = new EntitySchema<MaintenanceRequest>(options);
export default MaintenanceRequestEntity;
