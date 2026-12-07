import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Prospect } from '../models/prospect.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Prospect> = {
  name: "Prospect",
  tableName: "prospect",
  schema: "applications",
  columns: {
    prospect_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "prospect_pkey"},
    listing_id_ref: {"type": "uuid", "nullable": false},
    renter_account_id_ref: {"type": "uuid", "nullable": false},
    assigned_staff_membership_id_ref: {"type": "uuid", "nullable": true},
    application_id: {"type": "uuid", "nullable": true},
    stage: {"type": "text", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "prospect_prospect_id_listing_id_ref_key", "columns": ["prospect_id", "listing_id_ref"]},
  ],
  foreignKeys: [
    {"name": "prospect_application_id_fkey", "target": "RentalApplication", "columnNames": ["application_id"], "referencedColumnNames": ["application_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "prospect_context_3", "target": "RentalApplication", "columnNames": ["application_id", "listing_id_ref"], "referencedColumnNames": ["application_id", "listing_id_ref"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "prospect_context_4", "target": "ApplicationApplicant", "columnNames": ["application_id", "renter_account_id_ref"], "referencedColumnNames": ["application_id", "account_id_ref"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "prospect_listing_id_ref_idx", "columns": ["listing_id_ref"], "unique": false},
    {"name": "prospect_renter_account_id_ref_idx", "columns": ["renter_account_id_ref"], "unique": false},
    {"name": "prospect_assigned_staff_membership_id_ref_idx", "columns": ["assigned_staff_membership_id_ref"], "unique": false},
    {"name": "prospect_application_id_idx", "columns": ["application_id"], "unique": false},
  ],
};

export const ProspectEntity = new EntitySchema<Prospect>(options);
export default ProspectEntity;
