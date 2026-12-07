import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { RenewalResponse } from '../models/renewal_response.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<RenewalResponse> = {
  name: "RenewalResponse",
  tableName: "renewal_response",
  schema: "rentals",
  columns: {
    response_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "renewal_response_pkey"},
    offer_id: {"type": "uuid", "nullable": false},
    responding_party_id: {"type": "uuid", "nullable": false},
    response: {"type": "text", "nullable": false},
    counter_terms: {"type": "jsonb", "nullable": true},
    responded_at: {"type": "timestamp with time zone", "nullable": false},
    lease_id: {"type": "uuid", "nullable": false},
  },
  checks: [
    {"name": "renewal_response_response_check", "expression": "(response = ANY (ARRAY['accept'::text, 'decline'::text, 'counter'::text]))"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "renewal_response_offer_id_fkey", "target": "RenewalOffer", "columnNames": ["offer_id"], "referencedColumnNames": ["offer_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "renewal_response_responding_party_id_fkey", "target": "LeaseParty", "columnNames": ["responding_party_id"], "referencedColumnNames": ["party_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "renewal_response_context_2", "target": "RenewalOffer", "columnNames": ["offer_id", "lease_id"], "referencedColumnNames": ["offer_id", "lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "renewal_response_context_3", "target": "LeaseParty", "columnNames": ["responding_party_id", "lease_id"], "referencedColumnNames": ["party_id", "lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "renewal_response_offer_id_idx", "columns": ["offer_id"], "unique": false},
    {"name": "renewal_response_responding_party_id_idx", "columns": ["responding_party_id"], "unique": false},
  ],
};

export const RenewalResponseEntity = new EntitySchema<RenewalResponse>(options);
export default RenewalResponseEntity;
