import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { MoveChecklist } from '../models/move_checklist.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<MoveChecklist> = {
  name: "MoveChecklist",
  tableName: "move_checklist",
  schema: "households",
  columns: {
    checklist_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "move_checklist_pkey"},
    household_id: {"type": "uuid", "nullable": false},
    move_type: {"type": "text", "nullable": false},
    unit_id_ref: {"type": "uuid", "nullable": false},
    room_id_ref: {"type": "uuid", "nullable": true},
    planned_date: {"type": "date", "nullable": false},
    status: {"type": "text", "nullable": false},
  },
  checks: [
    {"name": "move_checklist_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "move_checklist_checklist_id_household_id_key", "columns": ["checklist_id", "household_id"]},
  ],
  foreignKeys: [
    {"name": "move_checklist_household_id_fkey", "target": "Household", "columnNames": ["household_id"], "referencedColumnNames": ["household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "move_checklist_household_id_idx", "columns": ["household_id"], "unique": false},
    {"name": "move_checklist_unit_id_ref_idx", "columns": ["unit_id_ref"], "unique": false},
    {"name": "move_checklist_room_id_ref_idx", "columns": ["room_id_ref"], "unique": false},
  ],
};

export const MoveChecklistEntity = new EntitySchema<MoveChecklist>(options);
export default MoveChecklistEntity;
