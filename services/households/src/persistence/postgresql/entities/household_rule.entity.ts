import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { HouseholdRule } from '../models/household_rule.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<HouseholdRule> = {
  name: "HouseholdRule",
  tableName: "household_rule",
  schema: "households",
  columns: {
    rule_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "household_rule_pkey"},
    household_id: {"type": "uuid", "nullable": false},
    author_member_id: {"type": "uuid", "nullable": false},
    title: {"type": "text", "nullable": false},
    description: {"type": "text", "nullable": false},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "household_rule_version_check", "expression": "(version >= 1)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "household_rule_author_member_id_fkey", "target": "HouseholdMember", "columnNames": ["author_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "household_rule_context_0", "target": "HouseholdMember", "columnNames": ["author_member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "household_rule_household_id_fkey", "target": "Household", "columnNames": ["household_id"], "referencedColumnNames": ["household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "household_rule_household_id_idx", "columns": ["household_id"], "unique": false},
    {"name": "household_rule_author_member_id_idx", "columns": ["author_member_id"], "unique": false},
  ],
};

export const HouseholdRuleEntity = new EntitySchema<HouseholdRule>(options);
export default HouseholdRuleEntity;
