import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Receipt } from '../models/receipt.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Receipt> = {
  name: "Receipt",
  tableName: "receipt",
  schema: "rentals",
  columns: {
    receipt_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "receipt_pkey"},
    payment_id: {"type": "uuid", "nullable": false},
    receipt_number: {"type": "text", "nullable": false},
    issued_at: {"type": "timestamp with time zone", "nullable": false},
    file_version_id_ref: {"type": "uuid", "nullable": true},
  },
  checks: [
  ],
  uniques: [
    {"name": "receipt_receipt_number_key", "columns": ["receipt_number"]},
  ],
  foreignKeys: [
    {"name": "receipt_payment_id_fkey", "target": "PaymentRecord", "columnNames": ["payment_id"], "referencedColumnNames": ["payment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "receipt_payment_id_idx", "columns": ["payment_id"], "unique": false},
    {"name": "receipt_file_version_id_ref_idx", "columns": ["file_version_id_ref"], "unique": false},
  ],
};

export const ReceiptEntity = new EntitySchema<Receipt>(options);
export default ReceiptEntity;
