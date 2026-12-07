import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ModerationCase } from '../models/moderation_case.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ModerationCase> = {
  name: "ModerationCase",
  tableName: "moderation_case",
  schema: "trust",
  columns: {
    case_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "moderation_case_pkey"},
    target_service: {"type": "text", "nullable": false},
    target_type: {"type": "text", "nullable": false},
    target_id_ref: {"type": "uuid", "nullable": false},
    status: {"type": "text", "nullable": false},
    opened_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "moderation_case_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "moderation_case_case_id_target_service_target_type_target_i_key", "columns": ["case_id", "target_service", "target_type", "target_id_ref"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "moderation_case_target_id_ref_idx", "columns": ["target_id_ref"], "unique": false},
  ],
};

export const ModerationCaseEntity = new EntitySchema<ModerationCase>(options);
export default ModerationCaseEntity;
