import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ModerationAction } from '../models/moderation_action.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ModerationAction> = {
  name: "ModerationAction",
  tableName: "moderation_action",
  schema: "trust",
  columns: {
    action_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "moderation_action_pkey"},
    case_id: {"type": "uuid", "nullable": false},
    moderator_account_id_ref: {"type": "uuid", "nullable": false},
    action_type: {"type": "text", "nullable": false},
    reason: {"type": "text", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
    expires_at: {"type": "timestamp with time zone", "nullable": true},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "moderation_action_version_check", "expression": "(version >= 1)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "moderation_action_case_id_fkey", "target": "ModerationCase", "columnNames": ["case_id"], "referencedColumnNames": ["case_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "moderation_action_case_id_idx", "columns": ["case_id"], "unique": false},
    {"name": "moderation_action_moderator_account_id_ref_idx", "columns": ["moderator_account_id_ref"], "unique": false},
  ],
};

export const ModerationActionEntity = new EntitySchema<ModerationAction>(options);
export default ModerationActionEntity;
