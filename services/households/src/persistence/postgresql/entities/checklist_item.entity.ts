import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ChecklistItem } from '../models/checklist_item.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ChecklistItem> = {
  name: "ChecklistItem",
  tableName: "checklist_item",
  schema: "households",
  columns: {
    item_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "checklist_item_pkey"},
    checklist_id: {"type": "uuid", "nullable": false},
    assigned_member_id: {"type": "uuid", "nullable": true},
    description: {"type": "text", "nullable": false},
    due_at: {"type": "timestamp with time zone", "nullable": true},
    status: {"type": "text", "nullable": false},
    completed_at: {"type": "timestamp with time zone", "nullable": true},
    household_id: {"type": "uuid", "nullable": false},
  },
  checks: [
    {"name": "checklist_item_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "checklist_item_assigned_member_id_fkey", "target": "HouseholdMember", "columnNames": ["assigned_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "checklist_item_checklist_id_fkey", "target": "MoveChecklist", "columnNames": ["checklist_id"], "referencedColumnNames": ["checklist_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "checklist_item_context_4", "target": "MoveChecklist", "columnNames": ["checklist_id", "household_id"], "referencedColumnNames": ["checklist_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "checklist_item_context_5", "target": "HouseholdMember", "columnNames": ["assigned_member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "checklist_item_checklist_id_idx", "columns": ["checklist_id"], "unique": false},
    {"name": "checklist_item_assigned_member_id_idx", "columns": ["assigned_member_id"], "unique": false},
  ],
};

export const ChecklistItemEntity = new EntitySchema<ChecklistItem>(options);
export default ChecklistItemEntity;
