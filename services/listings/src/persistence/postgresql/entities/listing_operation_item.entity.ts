import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ListingOperationItem } from '../models/listing_operation_item.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ListingOperationItem> = {
  name: "ListingOperationItem",
  tableName: "listing_operation_item",
  schema: "listings",
  columns: {
    item_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "listing_operation_item_pkey"},
    operation_id: {"type": "uuid", "nullable": false},
    listing_id_ref: {"type": "uuid", "nullable": true},
    item_number: {"type": "integer", "nullable": false},
    expected_listing_version: {"type": "integer", "nullable": true},
    status: {"type": "text", "nullable": false},
    error_code: {"type": "text", "nullable": true},
    completed_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "listing_operation_item_item_number_check", "expression": "(item_number >= 1)"},
    {"name": "listing_operation_item_expected_listing_version_check", "expression": "(expected_listing_version >= 1)"},
    {"name": "listing_operation_item_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "listing_operation_item_operation_id_item_number_key", "columns": ["operation_id", "item_number"]},
  ],
  foreignKeys: [
    {"name": "listing_operation_item_operation_id_fkey", "target": "ListingOperation", "columnNames": ["operation_id"], "referencedColumnNames": ["operation_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "listing_operation_item_operation_id_idx", "columns": ["operation_id"], "unique": false},
    {"name": "listing_operation_item_listing_id_ref_idx", "columns": ["listing_id_ref"], "unique": false},
  ],
};

export const ListingOperationItemEntity = new EntitySchema<ListingOperationItem>(options);
export default ListingOperationItemEntity;
