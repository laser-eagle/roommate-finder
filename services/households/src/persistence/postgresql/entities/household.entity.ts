import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Household } from '../models/household.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Household> = {
  name: "Household",
  tableName: "household",
  schema: "households",
  columns: {
    household_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "household_pkey"},
    created_by_account_id_ref: {"type": "uuid", "nullable": false},
    name: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    currency: {"type": "text", "nullable": false},
    unit_id_ref: {"type": "uuid", "nullable": true},
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "household_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "household_currency_check", "expression": "(currency ~ '^[A-Z]{3}$'::text)"},
    {"name": "household_status_check1", "expression": "(status = ANY (ARRAY['planning'::text, 'active'::text, 'closed'::text]))"},
  ],
  uniques: [
    {"name": "household_household_id_currency_key", "columns": ["household_id", "currency"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "household_created_by_account_id_ref_idx", "columns": ["created_by_account_id_ref"], "unique": false},
    {"name": "household_unit_id_ref_idx", "columns": ["unit_id_ref"], "unique": false},
  ],
};

export const HouseholdEntity = new EntitySchema<Household>(options);
export default HouseholdEntity;
