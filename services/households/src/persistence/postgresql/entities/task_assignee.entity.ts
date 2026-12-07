import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { TaskAssignee } from '../models/task_assignee.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<TaskAssignee> = {
  name: "TaskAssignee",
  tableName: "task_assignee",
  schema: "households",
  columns: {
    task_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "task_assignee_pkey"},
    member_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "task_assignee_pkey"},
    household_id: {"type": "uuid", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "task_assignee_context_2", "target": "HouseholdTask", "columnNames": ["task_id", "household_id"], "referencedColumnNames": ["task_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "task_assignee_context_3", "target": "HouseholdMember", "columnNames": ["member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "task_assignee_member_id_fkey", "target": "HouseholdMember", "columnNames": ["member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "task_assignee_task_id_fkey", "target": "HouseholdTask", "columnNames": ["task_id"], "referencedColumnNames": ["task_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
  ],
};

export const TaskAssigneeEntity = new EntitySchema<TaskAssignee>(options);
export default TaskAssigneeEntity;
