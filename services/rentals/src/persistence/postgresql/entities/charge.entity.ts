import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Charge } from '../models/charge.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Charge> = {
  name: "Charge",
  tableName: "charge",
  schema: "rentals",
  columns: {
    charge_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "charge_pkey"},
    lease_id: {"type": "uuid", "nullable": false},
    liable_party_id: {"type": "uuid", "nullable": false},
    charge_kind: {"type": "text", "nullable": false},
    amount_minor: {"type": "bigint", transformer: exactDecimal, "nullable": false},
    currency: {"type": "text", "nullable": false},
    due_on: {"type": "date", "nullable": false},
    status: {"type": "text", "nullable": false},
    operation_key: {"type": "text", "nullable": false},
    ledger_revision: {"type": "integer", "nullable": false, "default": 0},
  },
  checks: [
    {"name": "charge_currency_check", "expression": "(currency ~ '^[A-Z]{3}$'::text)"},
    {"name": "charge_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "charge_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "charge_ledger_revision_check", "expression": "(ledger_revision >= 0)"},
    {"name": "charge_amount_minor_check", "expression": "(amount_minor > 0)"},
  ],
  uniques: [
    {"name": "charge_operation_key_key", "columns": ["operation_key"]},
    {"name": "charge_charge_id_lease_id_currency_key", "columns": ["charge_id", "lease_id", "currency"]},
  ],
  foreignKeys: [
    {"name": "charge_lease_id_fkey", "target": "LeaseAgreement", "columnNames": ["lease_id"], "referencedColumnNames": ["lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "charge_liable_party_id_fkey", "target": "LeaseParty", "columnNames": ["liable_party_id"], "referencedColumnNames": ["party_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "charge_context_4", "target": "LeaseParty", "columnNames": ["liable_party_id", "lease_id"], "referencedColumnNames": ["party_id", "lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "charge_lease_id_idx", "columns": ["lease_id"], "unique": false},
    {"name": "charge_liable_party_id_idx", "columns": ["liable_party_id"], "unique": false},
  ],
};

export const ChargeEntity = new EntitySchema<Charge>(options);
export default ChargeEntity;
