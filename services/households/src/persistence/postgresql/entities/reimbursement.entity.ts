import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Reimbursement } from '../models/reimbursement.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Reimbursement> = {
  name: "Reimbursement",
  tableName: "reimbursement",
  schema: "households",
  columns: {
    reimbursement_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "reimbursement_pkey"},
    household_id: {"type": "uuid", "nullable": false},
    from_member_id: {"type": "uuid", "nullable": false},
    to_member_id: {"type": "uuid", "nullable": false},
    amount_minor: {"type": "bigint", transformer: exactDecimal, "nullable": false},
    currency: {"type": "text", "nullable": false},
    operation_key: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    paid_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "reimbursement_currency_check", "expression": "(currency ~ '^[A-Z]{3}$'::text)"},
    {"name": "reimbursement_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "reimbursement_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "reimbursement_amount_minor_check", "expression": "(amount_minor > 0)"},
    {"name": "reimbursement_check", "expression": "(from_member_id <> to_member_id)"},
  ],
  uniques: [
    {"name": "reimbursement_operation_key_key", "columns": ["operation_key"]},
  ],
  foreignKeys: [
    {"name": "reimbursement_context_12", "target": "HouseholdMember", "columnNames": ["from_member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "reimbursement_context_13", "target": "HouseholdMember", "columnNames": ["to_member_id", "household_id"], "referencedColumnNames": ["member_id", "household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "reimbursement_context_14", "target": "Household", "columnNames": ["household_id", "currency"], "referencedColumnNames": ["household_id", "currency"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "reimbursement_from_member_id_fkey", "target": "HouseholdMember", "columnNames": ["from_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "reimbursement_household_id_fkey", "target": "Household", "columnNames": ["household_id"], "referencedColumnNames": ["household_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "reimbursement_to_member_id_fkey", "target": "HouseholdMember", "columnNames": ["to_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "reimbursement_household_id_idx", "columns": ["household_id"], "unique": false},
    {"name": "reimbursement_from_member_id_idx", "columns": ["from_member_id"], "unique": false},
    {"name": "reimbursement_to_member_id_idx", "columns": ["to_member_id"], "unique": false},
  ],
};

export const ReimbursementEntity = new EntitySchema<Reimbursement>(options);
export default ReimbursementEntity;
