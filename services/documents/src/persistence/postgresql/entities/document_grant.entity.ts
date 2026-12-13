import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { DocumentGrant } from '../models/document_grant.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<DocumentGrant> = {
  name: "DocumentGrant",
  tableName: "document_grant",
  schema: "documents",
  columns: {
    grant_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "document_grant_pkey"},
    binding_id: {"type": "uuid", "nullable": false},
    recipient_account_id_ref: {"type": "uuid", "nullable": false},
    granted_by_account_id_ref: {"type": "uuid", "nullable": false},
    permission: {"type": "text", "nullable": false},
    granted_at: {"type": "timestamp with time zone", "nullable": false},
    expires_at: {"type": "timestamp with time zone", "nullable": true},
    revoked_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "document_grant_check", "expression": "((expires_at IS NULL) OR (expires_at > granted_at))"},
  ],
  uniques: [
    {"name": "document_grant_grant_id_binding_id_key", "columns": ["grant_id", "binding_id"]},
  ],
  foreignKeys: [
    {"name": "document_grant_binding_id_fkey", "target": "ResourceBinding", "columnNames": ["binding_id"], "referencedColumnNames": ["binding_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "document_grant_binding_id_idx", "columns": ["binding_id"], "unique": false},
    {"name": "document_grant_recipient_account_id_ref_idx", "columns": ["recipient_account_id_ref"], "unique": false},
    {"name": "document_grant_granted_by_account_id_ref_idx", "columns": ["granted_by_account_id_ref"], "unique": false},
    {"name": "document_one_unrevoked_grant", "columns": ["binding_id", "permission", "recipient_account_id_ref"], "unique": true, "where": "(revoked_at IS NULL)"},
  ],
};

export const DocumentGrantEntity = new EntitySchema<DocumentGrant>(options);
export default DocumentGrantEntity;
