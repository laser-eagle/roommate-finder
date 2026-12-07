import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ListingOperation } from '../models/listing_operation.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ListingOperation> = {
  name: "ListingOperation",
  tableName: "listing_operation",
  schema: "listings",
  columns: {
    operation_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "listing_operation_pkey"},
    actor_account_id_ref: {"type": "uuid", "nullable": false},
    operation_kind: {"type": "text", "nullable": false},
    operation_key: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    started_at: {"type": "timestamp with time zone", "nullable": false},
    completed_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "listing_operation_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "listing_operation_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "listing_operation_operation_key_key", "columns": ["operation_key"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "listing_operation_actor_account_id_ref_idx", "columns": ["actor_account_id_ref"], "unique": false},
  ],
};

export const ListingOperationEntity = new EntitySchema<ListingOperation>(options);
export default ListingOperationEntity;
