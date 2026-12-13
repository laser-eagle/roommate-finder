import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { MaintenanceUpdate } from '../models/maintenance_update.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<MaintenanceUpdate> = {
  name: "MaintenanceUpdate",
  tableName: "maintenance_update",
  schema: "rentals",
  columns: {
    update_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "maintenance_update_pkey"},
    maintenance_id: {"type": "uuid", "nullable": false},
    author_account_id_ref: {"type": "uuid", "nullable": false},
    body: {"type": "text", "nullable": false},
    previous_status: {"type": "text", "nullable": false},
    new_status: {"type": "text", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "maintenance_update_maintenance_id_fkey", "target": "MaintenanceRequest", "columnNames": ["maintenance_id"], "referencedColumnNames": ["maintenance_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "maintenance_update_maintenance_id_idx", "columns": ["maintenance_id"], "unique": false},
    {"name": "maintenance_update_author_account_id_ref_idx", "columns": ["author_account_id_ref"], "unique": false},
  ],
};

export const MaintenanceUpdateEntity = new EntitySchema<MaintenanceUpdate>(options);
export default MaintenanceUpdateEntity;
