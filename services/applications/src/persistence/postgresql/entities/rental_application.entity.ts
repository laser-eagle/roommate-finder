import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { RentalApplication } from '../models/rental_application.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<RentalApplication> = {
  name: "RentalApplication",
  tableName: "rental_application",
  schema: "applications",
  columns: {
    application_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "rental_application_pkey"},
    listing_id_ref: {"type": "uuid", "nullable": false},
    listing_version: {"type": "integer", "nullable": false},
    submitted_by_account_id_ref: {"type": "uuid", "nullable": false},
    status: {"type": "text", "nullable": false},
    operation_key: {"type": "text", "nullable": false},
    submitted_at: {"type": "timestamp with time zone", "nullable": false},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "rental_application_listing_version_check", "expression": "(listing_version >= 1)"},
    {"name": "rental_application_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "rental_application_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "rental_application_version_check", "expression": "(version >= 1)"},
    {"name": "rental_application_status_check1", "expression": "(status = ANY (ARRAY['submitted'::text, 'under_review'::text, 'info_requested'::text, 'approved'::text, 'declined'::text, 'withdrawn'::text]))"},
  ],
  uniques: [
    {"name": "rental_application_operation_key_key", "columns": ["operation_key"]},
    {"name": "rental_application_application_id_listing_id_ref_key", "columns": ["application_id", "listing_id_ref"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "rental_application_listing_id_ref_idx", "columns": ["listing_id_ref"], "unique": false},
    {"name": "rental_application_submitted_by_account_id_ref_idx", "columns": ["submitted_by_account_id_ref"], "unique": false},
  ],
};

export const RentalApplicationEntity = new EntitySchema<RentalApplication>(options);
export default RentalApplicationEntity;
