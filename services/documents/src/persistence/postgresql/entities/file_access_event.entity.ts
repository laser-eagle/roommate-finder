import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { FileAccessEvent } from '../models/file_access_event.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<FileAccessEvent> = {
  name: "FileAccessEvent",
  tableName: "file_access_event",
  schema: "documents",
  columns: {
    access_event_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "file_access_event_pkey"},
    binding_id: {"type": "uuid", "nullable": false},
    grant_id: {"type": "uuid", "nullable": true},
    actor_account_id_ref: {"type": "uuid", "nullable": true},
    action: {"type": "text", "nullable": false},
    outcome: {"type": "text", "nullable": false},
    occurred_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "file_access_event_binding_id_fkey", "target": "ResourceBinding", "columnNames": ["binding_id"], "referencedColumnNames": ["binding_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "file_access_event_grant_id_fkey", "target": "DocumentGrant", "columnNames": ["grant_id"], "referencedColumnNames": ["grant_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "file_access_event_context_0", "target": "DocumentGrant", "columnNames": ["grant_id", "binding_id"], "referencedColumnNames": ["grant_id", "binding_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "file_access_event_binding_id_idx", "columns": ["binding_id"], "unique": false},
    {"name": "file_access_event_grant_id_idx", "columns": ["grant_id"], "unique": false},
    {"name": "file_access_event_actor_account_id_ref_idx", "columns": ["actor_account_id_ref"], "unique": false},
  ],
};

export const FileAccessEventEntity = new EntitySchema<FileAccessEvent>(options);
export default FileAccessEventEntity;
