import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { RenewalOffer } from '../models/renewal_offer.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<RenewalOffer> = {
  name: "RenewalOffer",
  tableName: "renewal_offer",
  schema: "rentals",
  columns: {
    offer_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "renewal_offer_pkey"},
    lease_id: {"type": "uuid", "nullable": false},
    resulting_lease_id: {"type": "uuid", "nullable": true},
    proposed_start: {"type": "date", "nullable": false},
    proposed_end: {"type": "date", "nullable": false},
    proposed_terms: {"type": "jsonb", "nullable": false},
    response_deadline: {"type": "timestamp with time zone", "nullable": false},
    status: {"type": "text", "nullable": false},
    offered_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "renewal_offer_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "renewal_offer_check", "expression": "(proposed_end > proposed_start)"},
    {"name": "renewal_offer_check1", "expression": "((resulting_lease_id IS NULL) OR (resulting_lease_id <> lease_id))"},
  ],
  uniques: [
    {"name": "renewal_offer_offer_id_lease_id_key", "columns": ["offer_id", "lease_id"]},
  ],
  foreignKeys: [
    {"name": "renewal_offer_lease_id_fkey", "target": "LeaseAgreement", "columnNames": ["lease_id"], "referencedColumnNames": ["lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "renewal_offer_resulting_lease_id_fkey", "target": "LeaseAgreement", "columnNames": ["resulting_lease_id"], "referencedColumnNames": ["lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "renewal_offer_lease_id_idx", "columns": ["lease_id"], "unique": false},
    {"name": "renewal_offer_resulting_lease_id_idx", "columns": ["resulting_lease_id"], "unique": false},
  ],
};

export const RenewalOfferEntity = new EntitySchema<RenewalOffer>(options);
export default RenewalOfferEntity;
