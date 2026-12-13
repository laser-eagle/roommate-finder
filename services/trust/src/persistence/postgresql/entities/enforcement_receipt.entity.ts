import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { EnforcementReceipt } from '../models/enforcement_receipt.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<EnforcementReceipt> = {
  name: "EnforcementReceipt",
  tableName: "enforcement_receipt",
  schema: "trust",
  columns: {
    receipt_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "enforcement_receipt_pkey"},
    action_id: {"type": "uuid", "nullable": false},
    owner_service: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    applied_version: {"type": "integer", "nullable": false},
    acknowledged_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "enforcement_receipt_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "enforcement_receipt_applied_version_check", "expression": "(applied_version >= 1)"},
  ],
  uniques: [
    {"name": "enforcement_receipt_action_id_owner_service_key", "columns": ["action_id", "owner_service"]},
  ],
  foreignKeys: [
    {"name": "enforcement_receipt_action_id_fkey", "target": "ModerationAction", "columnNames": ["action_id"], "referencedColumnNames": ["action_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "enforcement_receipt_action_id_idx", "columns": ["action_id"], "unique": false},
  ],
};

export const EnforcementReceiptEntity = new EntitySchema<EnforcementReceipt>(options);
export default EnforcementReceiptEntity;
