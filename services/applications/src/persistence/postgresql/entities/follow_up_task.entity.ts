import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { FollowUpTask } from '../models/follow_up_task.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<FollowUpTask> = {
  name: "FollowUpTask",
  tableName: "follow_up_task",
  schema: "applications",
  columns: {
    task_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "follow_up_task_pkey"},
    prospect_id: {"type": "uuid", "nullable": false},
    assigned_staff_membership_id_ref: {"type": "uuid", "nullable": false},
    description: {"type": "text", "nullable": false},
    due_at: {"type": "timestamp with time zone", "nullable": false},
    status: {"type": "text", "nullable": false},
  },
  checks: [
    {"name": "follow_up_task_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "follow_up_task_prospect_id_fkey", "target": "Prospect", "columnNames": ["prospect_id"], "referencedColumnNames": ["prospect_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "follow_up_task_prospect_id_idx", "columns": ["prospect_id"], "unique": false},
    {"name": "follow_up_task_assigned_staff_membership_id_ref_idx", "columns": ["assigned_staff_membership_id_ref"], "unique": false},
  ],
};

export const FollowUpTaskEntity = new EntitySchema<FollowUpTask>(options);
export default FollowUpTaskEntity;
