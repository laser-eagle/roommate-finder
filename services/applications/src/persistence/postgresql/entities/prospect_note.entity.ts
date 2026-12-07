import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ProspectNote } from '../models/prospect_note.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ProspectNote> = {
  name: "ProspectNote",
  tableName: "prospect_note",
  schema: "applications",
  columns: {
    note_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "prospect_note_pkey"},
    prospect_id: {"type": "uuid", "nullable": false},
    author_account_id_ref: {"type": "uuid", "nullable": false},
    body: {"type": "text", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "prospect_note_prospect_id_fkey", "target": "Prospect", "columnNames": ["prospect_id"], "referencedColumnNames": ["prospect_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "prospect_note_prospect_id_idx", "columns": ["prospect_id"], "unique": false},
    {"name": "prospect_note_author_account_id_ref_idx", "columns": ["author_account_id_ref"], "unique": false},
  ],
};

export const ProspectNoteEntity = new EntitySchema<ProspectNote>(options);
export default ProspectNoteEntity;
