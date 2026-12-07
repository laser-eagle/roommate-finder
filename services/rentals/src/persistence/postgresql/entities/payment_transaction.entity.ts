import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PaymentTransaction } from '../models/payment_transaction.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<PaymentTransaction> = {
  name: "PaymentTransaction",
  tableName: "payment_transaction",
  schema: "rentals",
  columns: {
    transaction_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "payment_transaction_pkey"},
    payment_id: {"type": "uuid", "nullable": false},
    provider: {"type": "text", "nullable": false},
    provider_reference: {"type": "text", "nullable": true},
    operation_key: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    updated_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "payment_transaction_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "payment_transaction_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "payment_transaction_provider_reference_key", "columns": ["provider_reference"]},
    {"name": "payment_transaction_operation_key_key", "columns": ["operation_key"]},
  ],
  foreignKeys: [
    {"name": "payment_transaction_payment_id_fkey", "target": "PaymentRecord", "columnNames": ["payment_id"], "referencedColumnNames": ["payment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "payment_transaction_payment_id_idx", "columns": ["payment_id"], "unique": false},
  ],
};

export const PaymentTransactionEntity = new EntitySchema<PaymentTransaction>(options);
export default PaymentTransactionEntity;
