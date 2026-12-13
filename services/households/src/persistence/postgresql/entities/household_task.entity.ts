import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { HouseholdTask } from '../models/household_task.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<HouseholdTask> = {
  name: "HouseholdTask",
  tableName: "household_task",
  schema: "households",
  columns: {
    task_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "household_task_pkey"},
    household_id: {"type": "uuid", "nullable": false},
    created_by_member_id: {"type": "uuid", "nullable": false},
    title: {"type": "text", "nullable": false},
    due_at: {"type": "timestamp with time zone", "nullable": true},
    status: {"type": "text", "nullable": false},
    completed_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "household_task_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "household_task_task_id_household_id_key", "columns": ["task_id", "household_id"]},
  ],
  foreignKeys: [
    {"name": "household_task_context_1", "target": "HouseholdMember", "columnNames": ["created_by_member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "household_task_created_by_member_id_fkey", "target": "HouseholdMember", "columnNames": ["created_by_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "household_task_household_id_fkey", "target": "Household", "columnNames": ["household_id"], "referencedColumnNames": ["household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "household_task_household_id_idx", "columns": ["household_id"], "unique": false},
    {"name": "household_task_created_by_member_id_idx", "columns": ["created_by_member_id"], "unique": false},
  ],
};

export const HouseholdTaskEntity = new EntitySchema<HouseholdTask>(options);
export default HouseholdTaskEntity;
