import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { SavedListing } from '../models/saved_listing.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<SavedListing> = {
  name: "SavedListing",
  tableName: "saved_listing",
  schema: "listings",
  columns: {
    saved_listing_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "saved_listing_pkey"},
    account_id_ref: {"type": "uuid", "nullable": false},
    listing_id_ref: {"type": "uuid", "nullable": false},
    favorite: {"type": "boolean", "nullable": false},
    private_note: {"type": "text", "nullable": true},
    labels: {"type": "jsonb", "nullable": false},
    saved_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "saved_listing_account_id_ref_listing_id_ref_key", "columns": ["account_id_ref", "listing_id_ref"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "saved_listing_account_id_ref_idx", "columns": ["account_id_ref"], "unique": false},
    {"name": "saved_listing_listing_id_ref_idx", "columns": ["listing_id_ref"], "unique": false},
  ],
};

export const SavedListingEntity = new EntitySchema<SavedListing>(options);
export default SavedListingEntity;
