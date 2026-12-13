import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PaymentRecord } from '../models/payment_record.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<PaymentRecord> = {
  name: "PaymentRecord",
  tableName: "payment_record",
  schema: "rentals",
  columns: {
    payment_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "payment_record_pkey"},
    lease_id: {"type": "uuid", "nullable": false},
    payer_account_id_ref: {"type": "uuid", "nullable": false},
    recipient_party_id: {"type": "uuid", "nullable": false},
    amount_minor: {"type": "bigint", transformer: exactDecimal, "nullable": false},
    currency: {"type": "text", "nullable": false},
    method: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    paid_at: {"type": "timestamp with time zone", "nullable": false},
    operation_key: {"type": "text", "nullable": false},
    ledger_revision: {"type": "integer", "nullable": false, "default": 0},
  },
  checks: [
    {"name": "payment_record_currency_check", "expression": "(currency ~ '^[A-Z]{3}$'::text)"},
    {"name": "payment_record_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "payment_record_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "payment_record_ledger_revision_check", "expression": "(ledger_revision >= 0)"},
    {"name": "payment_record_amount_minor_check", "expression": "(amount_minor > 0)"},
  ],
  uniques: [
    {"name": "payment_record_operation_key_key", "columns": ["operation_key"]},
    {"name": "payment_record_payment_id_lease_id_currency_key", "columns": ["payment_id", "lease_id", "currency"]},
  ],
  foreignKeys: [
    {"name": "payment_record_lease_id_fkey", "target": "LeaseAgreement", "columnNames": ["lease_id"], "referencedColumnNames": ["lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_record_recipient_party_id_fkey", "target": "LeaseParty", "columnNames": ["recipient_party_id"], "referencedColumnNames": ["party_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "payment_record_context_5", "target": "LeaseParty", "columnNames": ["recipient_party_id", "lease_id"], "referencedColumnNames": ["party_id", "lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "payment_record_lease_id_idx", "columns": ["lease_id"], "unique": false},
    {"name": "payment_record_payer_account_id_ref_idx", "columns": ["payer_account_id_ref"], "unique": false},
    {"name": "payment_record_recipient_party_id_idx", "columns": ["recipient_party_id"], "unique": false},
  ],
};

export const PaymentRecordEntity = new EntitySchema<PaymentRecord>(options);
export default PaymentRecordEntity;
