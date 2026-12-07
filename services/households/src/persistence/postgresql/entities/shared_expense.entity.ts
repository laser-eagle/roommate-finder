import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { SharedExpense } from '../models/shared_expense.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<SharedExpense> = {
  name: "SharedExpense",
  tableName: "shared_expense",
  schema: "households",
  columns: {
    expense_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "shared_expense_pkey"},
    household_id: {"type": "uuid", "nullable": false},
    payer_member_id: {"type": "uuid", "nullable": false},
    description: {"type": "text", "nullable": false},
    amount_minor: {"type": "bigint", transformer: exactDecimal, "nullable": false},
    currency: {"type": "text", "nullable": false},
    operation_key: {"type": "text", "nullable": false},
    rental_charge_id_ref: {"type": "uuid", "nullable": true},
    incurred_at: {"type": "timestamp with time zone", "nullable": false},
    status: {"type": "text", "nullable": false},
    ledger_revision: {"type": "integer", "nullable": false, "default": 0},
  },
  checks: [
    {"name": "shared_expense_currency_check", "expression": "(currency ~ '^[A-Z]{3}$'::text)"},
    {"name": "shared_expense_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "shared_expense_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "shared_expense_ledger_revision_check", "expression": "(ledger_revision >= 0)"},
    {"name": "shared_expense_amount_minor_check", "expression": "(amount_minor > 0)"},
  ],
  uniques: [
    {"name": "shared_expense_operation_key_key", "columns": ["operation_key"]},
    {"name": "shared_expense_expense_id_household_id_key", "columns": ["expense_id", "household_id"]},
  ],
  foreignKeys: [
    {"name": "shared_expense_context_8", "target": "HouseholdMember", "columnNames": ["payer_member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shared_expense_context_9", "target": "Household", "columnNames": ["household_id", "currency"], "referencedColumnNames": ["household_id", "currency"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shared_expense_household_id_fkey", "target": "Household", "columnNames": ["household_id"], "referencedColumnNames": ["household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shared_expense_payer_member_id_fkey", "target": "HouseholdMember", "columnNames": ["payer_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "shared_expense_household_id_idx", "columns": ["household_id"], "unique": false},
    {"name": "shared_expense_payer_member_id_idx", "columns": ["payer_member_id"], "unique": false},
    {"name": "shared_expense_rental_charge_id_ref_idx", "columns": ["rental_charge_id_ref"], "unique": false},
  ],
};

export const SharedExpenseEntity = new EntitySchema<SharedExpense>(options);
export default SharedExpenseEntity;
