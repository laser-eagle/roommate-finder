import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { LeaseParty } from '../models/lease_party.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<LeaseParty> = {
  name: "LeaseParty",
  tableName: "lease_party",
  schema: "rentals",
  columns: {
    party_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "lease_party_pkey"},
    lease_id: {"type": "uuid", "nullable": false},
    account_id_ref: {"type": "uuid", "nullable": false},
    party_role: {"type": "text", "nullable": false},
    joined_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "lease_party_party_role_check", "expression": "(party_role = ANY (ARRAY['tenant'::text, 'landlord'::text]))"},
  ],
  uniques: [
    {"name": "lease_party_lease_id_account_id_ref_party_role_key", "columns": ["lease_id", "account_id_ref", "party_role"]},
    {"name": "lease_party_party_id_lease_id_key", "columns": ["party_id", "lease_id"]},
  ],
  foreignKeys: [
    {"name": "lease_party_lease_id_fkey", "target": "LeaseAgreement", "columnNames": ["lease_id"], "referencedColumnNames": ["lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "lease_party_lease_id_idx", "columns": ["lease_id"], "unique": false},
    {"name": "lease_party_account_id_ref_idx", "columns": ["account_id_ref"], "unique": false},
  ],
};

export const LeasePartyEntity = new EntitySchema<LeaseParty>(options);
export default LeasePartyEntity;
