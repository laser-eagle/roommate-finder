import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ApplicationDocument } from '../models/application_document.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ApplicationDocument> = {
  name: "ApplicationDocument",
  tableName: "application_document",
  schema: "applications",
  columns: {
    application_document_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "application_document_pkey"},
    application_id: {"type": "uuid", "nullable": false},
    applicant_account_id_ref: {"type": "uuid", "nullable": false},
    file_version_id_ref: {"type": "uuid", "nullable": false},
    binding_id_ref: {"type": "uuid", "nullable": false},
    document_kind: {"type": "text", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "application_document_application_id_fkey", "target": "RentalApplication", "columnNames": ["application_id"], "referencedColumnNames": ["application_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "application_document_context_0", "target": "ApplicationApplicant", "columnNames": ["application_id", "applicant_account_id_ref"], "referencedColumnNames": ["application_id", "account_id_ref"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "application_document_application_id_idx", "columns": ["application_id"], "unique": false},
    {"name": "application_document_applicant_account_id_ref_idx", "columns": ["applicant_account_id_ref"], "unique": false},
    {"name": "application_document_file_version_id_ref_idx", "columns": ["file_version_id_ref"], "unique": false},
    {"name": "application_document_binding_id_ref_idx", "columns": ["binding_id_ref"], "unique": false},
  ],
};

export const ApplicationDocumentEntity = new EntitySchema<ApplicationDocument>(options);
export default ApplicationDocumentEntity;
