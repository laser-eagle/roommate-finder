import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { MaintenanceAttachment } from '../models/maintenance_attachment.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<MaintenanceAttachment> = {
  name: "MaintenanceAttachment",
  tableName: "maintenance_attachment",
  schema: "rentals",
  columns: {
    attachment_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "maintenance_attachment_pkey"},
    maintenance_id: {"type": "uuid", "nullable": false},
    file_version_id_ref: {"type": "uuid", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "maintenance_attachment_maintenance_id_fkey", "target": "MaintenanceRequest", "columnNames": ["maintenance_id"], "referencedColumnNames": ["maintenance_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "maintenance_attachment_maintenance_id_idx", "columns": ["maintenance_id"], "unique": false},
    {"name": "maintenance_attachment_file_version_id_ref_idx", "columns": ["file_version_id_ref"], "unique": false},
  ],
};

export const MaintenanceAttachmentEntity = new EntitySchema<MaintenanceAttachment>(options);
export default MaintenanceAttachmentEntity;
