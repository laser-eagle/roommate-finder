import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ConditionRecord } from '../models/condition_record.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ConditionRecord> = {
  name: "ConditionRecord",
  tableName: "condition_record",
  schema: "households",
  columns: {
    condition_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "condition_record_pkey"},
    checklist_id: {"type": "uuid", "nullable": false},
    observed_by_member_id: {"type": "uuid", "nullable": false},
    description: {"type": "text", "nullable": false},
    meter_readings: {"type": "jsonb", "nullable": false},
    observed_at: {"type": "timestamp with time zone", "nullable": false},
    household_id: {"type": "uuid", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "condition_record_checklist_id_fkey", "target": "MoveChecklist", "columnNames": ["checklist_id"], "referencedColumnNames": ["checklist_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "condition_record_context_6", "target": "MoveChecklist", "columnNames": ["checklist_id", "household_id"], "referencedColumnNames": ["checklist_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "condition_record_context_7", "target": "HouseholdMember", "columnNames": ["observed_by_member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "condition_record_observed_by_member_id_fkey", "target": "HouseholdMember", "columnNames": ["observed_by_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "condition_record_checklist_id_idx", "columns": ["checklist_id"], "unique": false},
    {"name": "condition_record_observed_by_member_id_idx", "columns": ["observed_by_member_id"], "unique": false},
  ],
};

export const ConditionRecordEntity = new EntitySchema<ConditionRecord>(options);
export default ConditionRecordEntity;
