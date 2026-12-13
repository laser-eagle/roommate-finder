import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { SignatureRequest } from '../models/signature_request.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<SignatureRequest> = {
  name: "SignatureRequest",
  tableName: "signature_request",
  schema: "rentals",
  columns: {
    signature_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "signature_request_pkey"},
    lease_document_id: {"type": "uuid", "nullable": false},
    party_id: {"type": "uuid", "nullable": false},
    method: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    external_reference: {"type": "text", "nullable": true},
    signed_file_version_id_ref: {"type": "uuid", "nullable": true},
    signed_at: {"type": "timestamp with time zone", "nullable": true},
    lease_id: {"type": "uuid", "nullable": false},
  },
  checks: [
    {"name": "signature_request_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "signature_request_lease_document_id_fkey", "target": "LeaseDocument", "columnNames": ["lease_document_id"], "referencedColumnNames": ["lease_document_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "signature_request_party_id_fkey", "target": "LeaseParty", "columnNames": ["party_id"], "referencedColumnNames": ["party_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "signature_request_context_0", "target": "LeaseDocument", "columnNames": ["lease_document_id", "lease_id"], "referencedColumnNames": ["lease_document_id", "lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "signature_request_context_1", "target": "LeaseParty", "columnNames": ["party_id", "lease_id"], "referencedColumnNames": ["party_id", "lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "signature_request_lease_document_id_idx", "columns": ["lease_document_id"], "unique": false},
    {"name": "signature_request_party_id_idx", "columns": ["party_id"], "unique": false},
    {"name": "signature_request_signed_file_version_id_ref_idx", "columns": ["signed_file_version_id_ref"], "unique": false},
  ],
};

export const SignatureRequestEntity = new EntitySchema<SignatureRequest>(options);
export default SignatureRequestEntity;
