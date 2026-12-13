import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ListingImport } from '../models/listing_import.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ListingImport> = {
  name: "ListingImport",
  tableName: "listing_import",
  schema: "listings",
  columns: {
    import_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "listing_import_pkey"},
    operation_id: {"type": "uuid", "nullable": true},
    source_file_version_id_ref: {"type": "uuid", "nullable": false},
    format: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    uploaded_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "listing_import_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "listing_import_operation_id_key", "columns": ["operation_id"]},
  ],
  foreignKeys: [
    {"name": "listing_import_operation_id_fkey", "target": "ListingOperation", "columnNames": ["operation_id"], "referencedColumnNames": ["operation_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "listing_import_operation_id_idx", "columns": ["operation_id"], "unique": false},
    {"name": "listing_import_source_file_version_id_ref_idx", "columns": ["source_file_version_id_ref"], "unique": false},
  ],
};

export const ListingImportEntity = new EntitySchema<ListingImport>(options);
export default ListingImportEntity;
