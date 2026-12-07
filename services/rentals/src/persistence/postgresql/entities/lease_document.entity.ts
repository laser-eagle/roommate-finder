import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { LeaseDocument } from '../models/lease_document.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<LeaseDocument> = {
  name: "LeaseDocument",
  tableName: "lease_document",
  schema: "rentals",
  columns: {
    lease_document_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "lease_document_pkey"},
    lease_id: {"type": "uuid", "nullable": false},
    file_version_id_ref: {"type": "uuid", "nullable": false},
    binding_id_ref: {"type": "uuid", "nullable": false},
    document_kind: {"type": "text", "nullable": false},
    attached_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "lease_document_lease_document_id_lease_id_key", "columns": ["lease_document_id", "lease_id"]},
  ],
  foreignKeys: [
    {"name": "lease_document_lease_id_fkey", "target": "LeaseAgreement", "columnNames": ["lease_id"], "referencedColumnNames": ["lease_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "lease_document_lease_id_idx", "columns": ["lease_id"], "unique": false},
    {"name": "lease_document_file_version_id_ref_idx", "columns": ["file_version_id_ref"], "unique": false},
    {"name": "lease_document_binding_id_ref_idx", "columns": ["binding_id_ref"], "unique": false},
  ],
};

export const LeaseDocumentEntity = new EntitySchema<LeaseDocument>(options);
export default LeaseDocumentEntity;
