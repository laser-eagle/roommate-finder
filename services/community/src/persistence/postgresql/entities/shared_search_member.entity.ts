import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { SharedSearchMember } from '../models/shared_search_member.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<SharedSearchMember> = {
  name: "SharedSearchMember",
  tableName: "shared_search_member",
  schema: "community",
  columns: {
    member_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "shared_search_member_pkey"},
    shared_search_id: {"type": "uuid", "nullable": false},
    account_id_ref: {"type": "uuid", "nullable": false},
    role: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    preference_snapshot: {"type": "jsonb", "nullable": false},
    joined_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "shared_search_member_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "shared_search_member_shared_search_id_account_id_ref_key", "columns": ["shared_search_id", "account_id_ref"]},
    {"name": "shared_search_member_member_id_shared_search_id_key", "columns": ["member_id", "shared_search_id"]},
  ],
  foreignKeys: [
    {"name": "shared_search_member_shared_search_id_fkey", "target": "SharedSearch", "columnNames": ["shared_search_id"], "referencedColumnNames": ["shared_search_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "shared_search_member_shared_search_id_idx", "columns": ["shared_search_id"], "unique": false},
    {"name": "shared_search_member_account_id_ref_idx", "columns": ["account_id_ref"], "unique": false},
  ],
};

export const SharedSearchMemberEntity = new EntitySchema<SharedSearchMember>(options);
export default SharedSearchMemberEntity;
