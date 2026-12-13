import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ModerationAppeal } from '../models/moderation_appeal.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ModerationAppeal> = {
  name: "ModerationAppeal",
  tableName: "moderation_appeal",
  schema: "trust",
  columns: {
    appeal_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "moderation_appeal_pkey"},
    action_id: {"type": "uuid", "nullable": false},
    appellant_account_id_ref: {"type": "uuid", "nullable": false},
    reason: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    reviewer_account_id_ref: {"type": "uuid", "nullable": true},
    outcome: {"type": "text", "nullable": true},
    submitted_at: {"type": "timestamp with time zone", "nullable": false},
    reviewed_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "moderation_appeal_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "moderation_appeal_action_id_fkey", "target": "ModerationAction", "columnNames": ["action_id"], "referencedColumnNames": ["action_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "moderation_appeal_action_id_idx", "columns": ["action_id"], "unique": false},
    {"name": "moderation_appeal_appellant_account_id_ref_idx", "columns": ["appellant_account_id_ref"], "unique": false},
    {"name": "moderation_appeal_reviewer_account_id_ref_idx", "columns": ["reviewer_account_id_ref"], "unique": false},
  ],
};

export const ModerationAppealEntity = new EntitySchema<ModerationAppeal>(options);
export default ModerationAppealEntity;
