import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PaymentAllocation } from '../models/payment_allocation.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<PaymentAllocation> = {
  name: "PaymentAllocation",
  tableName: "payment_allocation",
  schema: "rentals",
  columns: {
    allocation_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "payment_allocation_pkey"},
    payment_id: {"type": "uuid", "nullable": false},
    charge_id: {"type": "uuid", "nullable": false},
    adjustment_id: {"type": "uuid", "nullable": true},
    reverses_allocation_id: {"type": "uuid", "nullable": true},
    amount_minor: {"type": "bigint", transformer: exactDecimal, "nullable": false},
    recorded_at: {"type": "timestamp with time zone", "nullable": false},
    lease_id: {"type": "uuid", "nullable": false},
    currency: {"type": "text", "nullable": false},
  },
  checks: [
    {"name": "payment_allocation_currency_check", "expression": "(currency ~ '^[A-Z]{3}$'::text)"},
    {"name": "payment_allocation_check", "expression": "(((amount_minor > 0) AND (adjustment_id IS NULL) AND (reverses_allocation_id IS NULL)) OR ((amount_minor < 0) AND (adjustment_id IS NOT NULL) AND (reverses_allocation_id IS NOT NULL)))"},
    {"name": "payment_allocation_check1", "expression": "(allocation_id <> reverses_allocation_id)"},
  ],
  uniques: [
    {"name": "payment_allocation_allocation_id_payment_id_charge_id_key", "columns": ["allocation_id", "payment_id", "charge_id"]},
  ],
  foreignKeys: [
    {"name": "payment_allocation_payment_id_fkey", "target": "PaymentRecord", "columnNames": ["payment_id"], "referencedColumnNames": ["payment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_allocation_charge_id_fkey", "target": "Charge", "columnNames": ["charge_id"], "referencedColumnNames": ["charge_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_allocation_adjustment_id_fkey", "target": "PaymentAdjustment", "columnNames": ["adjustment_id"], "referencedColumnNames": ["adjustment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_allocation_reverses_allocation_id_fkey", "target": "PaymentAllocation", "columnNames": ["reverses_allocation_id"], "referencedColumnNames": ["allocation_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_allocation_context_6", "target": "PaymentRecord", "columnNames": ["payment_id", "lease_id", "currency"], "referencedColumnNames": ["payment_id", "lease_id", "currency"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_allocation_context_7", "target": "Charge", "columnNames": ["charge_id", "lease_id", "currency"], "referencedColumnNames": ["charge_id", "lease_id", "currency"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_allocation_context_8", "target": "PaymentAdjustment", "columnNames": ["adjustment_id", "payment_id"], "referencedColumnNames": ["adjustment_id", "payment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_allocation_context_9", "target": "PaymentAllocation", "columnNames": ["reverses_allocation_id", "payment_id", "charge_id"], "referencedColumnNames": ["allocation_id", "payment_id", "charge_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "payment_allocation_payment_id_idx", "columns": ["payment_id"], "unique": false},
    {"name": "payment_allocation_charge_id_idx", "columns": ["charge_id"], "unique": false},
    {"name": "payment_allocation_adjustment_id_idx", "columns": ["adjustment_id"], "unique": false},
    {"name": "payment_allocation_reverses_allocation_id_idx", "columns": ["reverses_allocation_id"], "unique": false},
  ],
};

export const PaymentAllocationEntity = new EntitySchema<PaymentAllocation>(options);
export default PaymentAllocationEntity;
