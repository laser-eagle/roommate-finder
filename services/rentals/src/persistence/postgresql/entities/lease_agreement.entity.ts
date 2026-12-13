import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { LeaseAgreement } from '../models/lease_agreement.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<LeaseAgreement> = {
  name: "LeaseAgreement",
  tableName: "lease_agreement",
  schema: "rentals",
  columns: {
    lease_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "lease_agreement_pkey"},
    application_id_ref: {"type": "uuid", "nullable": false},
    listing_id_ref: {"type": "uuid", "nullable": false},
    unit_id_ref: {"type": "uuid", "nullable": false},
    room_id_ref: {"type": "uuid", "nullable": true},
    organization_id_ref: {"type": "uuid", "nullable": true},
    created_by_account_id_ref: {"type": "uuid", "nullable": false},
    starts_on: {"type": "date", "nullable": false},
    ends_on: {"type": "date", "nullable": false},
    agreed_terms: {"type": "jsonb", "nullable": false},
    status: {"type": "text", "nullable": false},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "lease_agreement_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "lease_agreement_version_check", "expression": "(version >= 1)"},
    {"name": "lease_agreement_check", "expression": "(ends_on > starts_on)"},
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "lease_agreement_application_id_ref_idx", "columns": ["application_id_ref"], "unique": false},
    {"name": "lease_agreement_listing_id_ref_idx", "columns": ["listing_id_ref"], "unique": false},
    {"name": "lease_agreement_unit_id_ref_idx", "columns": ["unit_id_ref"], "unique": false},
    {"name": "lease_agreement_room_id_ref_idx", "columns": ["room_id_ref"], "unique": false},
    {"name": "lease_agreement_organization_id_ref_idx", "columns": ["organization_id_ref"], "unique": false},
    {"name": "lease_agreement_created_by_account_id_ref_idx", "columns": ["created_by_account_id_ref"], "unique": false},
  ],
};

export const LeaseAgreementEntity = new EntitySchema<LeaseAgreement>(options);
export default LeaseAgreementEntity;
