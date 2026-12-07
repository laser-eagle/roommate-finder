import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ConditionAttachment } from '../models/condition_attachment.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ConditionAttachment> = {
  name: "ConditionAttachment",
  tableName: "condition_attachment",
  schema: "households",
  columns: {
    attachment_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "condition_attachment_pkey"},
    condition_id: {"type": "uuid", "nullable": false},
    file_version_id_ref: {"type": "uuid", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "condition_attachment_condition_id_fkey", "target": "ConditionRecord", "columnNames": ["condition_id"], "referencedColumnNames": ["condition_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "condition_attachment_condition_id_idx", "columns": ["condition_id"], "unique": false},
    {"name": "condition_attachment_file_version_id_ref_idx", "columns": ["file_version_id_ref"], "unique": false},
  ],
};

export const ConditionAttachmentEntity = new EntitySchema<ConditionAttachment>(options);
export default ConditionAttachmentEntity;
