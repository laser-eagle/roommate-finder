import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ExpenseShare } from '../models/expense_share.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ExpenseShare> = {
  name: "ExpenseShare",
  tableName: "expense_share",
  schema: "households",
  columns: {
    expense_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "expense_share_pkey"},
    member_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "expense_share_pkey"},
    share_minor: {"type": "bigint", transformer: exactDecimal, "nullable": false},
    household_id: {"type": "uuid", "nullable": false},
  },
  checks: [
    {"name": "expense_share_share_minor_check", "expression": "(share_minor >= 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "expense_share_context_10", "target": "SharedExpense", "columnNames": ["expense_id", "household_id"], "referencedColumnNames": ["expense_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "expense_share_context_11", "target": "HouseholdMember", "columnNames": ["member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "expense_share_expense_id_fkey", "target": "SharedExpense", "columnNames": ["expense_id"], "referencedColumnNames": ["expense_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "expense_share_member_id_fkey", "target": "HouseholdMember", "columnNames": ["member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
  ],
};

export const ExpenseShareEntity = new EntitySchema<ExpenseShare>(options);
export default ExpenseShareEntity;
