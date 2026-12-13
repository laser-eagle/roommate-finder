import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { HouseholdMember } from '../models/household_member.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<HouseholdMember> = {
  name: "HouseholdMember",
  tableName: "household_member",
  schema: "households",
  columns: {
    member_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "household_member_pkey"},
    household_id: {"type": "uuid", "nullable": false},
    account_id_ref: {"type": "uuid", "nullable": false},
    role: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    joined_at: {"type": "timestamp with time zone", "nullable": false},
    left_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "household_member_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "household_member_member_id_household_id_key", "columns": ["member_id", "household_id"]},
  ],
  foreignKeys: [
    {"name": "household_member_household_id_fkey", "target": "Household", "columnNames": ["household_id"], "referencedColumnNames": ["household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "household_member_household_id_idx", "columns": ["household_id"], "unique": false},
    {"name": "household_member_account_id_ref_idx", "columns": ["account_id_ref"], "unique": false},
    {"name": "household_one_current_member", "columns": ["account_id_ref", "household_id"], "unique": true, "where": "(left_at IS NULL)"},
  ],
};

export const HouseholdMemberEntity = new EntitySchema<HouseholdMember>(options);
export default HouseholdMemberEntity;
