import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PaymentAdjustment } from '../models/payment_adjustment.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<PaymentAdjustment> = {
  name: "PaymentAdjustment",
  tableName: "payment_adjustment",
  schema: "rentals",
  columns: {
    adjustment_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "payment_adjustment_pkey"},
    payment_id: {"type": "uuid", "nullable": false},
    adjustment_type: {"type": "text", "nullable": false},
    amount_minor: {"type": "bigint", transformer: exactDecimal, "nullable": false},
    reason: {"type": "text", "nullable": false},
    operation_key: {"type": "text", "nullable": false},
    recorded_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "payment_adjustment_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "payment_adjustment_amount_minor_check", "expression": "(amount_minor > 0)"},
    {"name": "payment_adjustment_adjustment_type_check", "expression": "(adjustment_type = ANY (ARRAY['refund'::text, 'reversal'::text]))"},
  ],
  uniques: [
    {"name": "payment_adjustment_operation_key_key", "columns": ["operation_key"]},
    {"name": "payment_adjustment_adjustment_id_payment_id_key", "columns": ["adjustment_id", "payment_id"]},
  ],
  foreignKeys: [
    {"name": "payment_adjustment_payment_id_fkey", "target": "PaymentRecord", "columnNames": ["payment_id"], "referencedColumnNames": ["payment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "payment_adjustment_payment_id_idx", "columns": ["payment_id"], "unique": false},
  ],
};

export const PaymentAdjustmentEntity = new EntitySchema<PaymentAdjustment>(options);
export default PaymentAdjustmentEntity;
