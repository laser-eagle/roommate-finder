import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { InformationRequest } from '../models/information_request.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<InformationRequest> = {
  name: "InformationRequest",
  tableName: "information_request",
  schema: "applications",
  columns: {
    request_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "information_request_pkey"},
    review_id: {"type": "uuid", "nullable": false},
    requested_from_account_id_ref: {"type": "uuid", "nullable": false},
    question: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    response_text: {"type": "text", "nullable": true},
    response_snapshot_id_ref: {"type": "uuid", "nullable": true},
    requested_at: {"type": "timestamp with time zone", "nullable": false},
    responded_at: {"type": "timestamp with time zone", "nullable": true},
    application_id: {"type": "uuid", "nullable": false},
  },
  checks: [
    {"name": "information_request_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "information_request_review_id_fkey", "target": "ApplicationReview", "columnNames": ["review_id"], "referencedColumnNames": ["review_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "information_request_context_1", "target": "ApplicationReview", "columnNames": ["review_id", "application_id"], "referencedColumnNames": ["review_id", "application_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "information_request_context_2", "target": "ApplicationApplicant", "columnNames": ["application_id", "requested_from_account_id_ref"], "referencedColumnNames": ["application_id", "account_id_ref"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "information_request_review_id_idx", "columns": ["review_id"], "unique": false},
    {"name": "information_request_requested_from_account_id_ref_idx", "columns": ["requested_from_account_id_ref"], "unique": false},
    {"name": "information_request_response_snapshot_id_ref_idx", "columns": ["response_snapshot_id_ref"], "unique": false},
  ],
};

export const InformationRequestEntity = new EntitySchema<InformationRequest>(options);
export default InformationRequestEntity;
