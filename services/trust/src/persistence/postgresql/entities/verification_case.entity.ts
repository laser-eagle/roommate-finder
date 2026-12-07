import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { VerificationCase } from '../models/verification_case.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<VerificationCase> = {
  name: "VerificationCase",
  tableName: "verification_case",
  schema: "trust",
  columns: {
    verification_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "verification_case_pkey"},
    verification_type: {"type": "text", "nullable": false},
    subject_type: {"type": "text", "nullable": false},
    subject_id_ref: {"type": "uuid", "nullable": false},
    requested_by_account_id_ref: {"type": "uuid", "nullable": false},
    institution: {"type": "text", "nullable": true},
    status: {"type": "text", "nullable": false},
    submitted_at: {"type": "timestamp with time zone", "nullable": false},
    expires_at: {"type": "timestamp with time zone", "nullable": true},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "verification_case_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "verification_case_version_check", "expression": "(version >= 1)"},
    {"name": "verification_case_check", "expression": "(((verification_type = ANY (ARRAY['student'::text, 'identity'::text])) AND (subject_type = 'account'::text)) OR ((verification_type = 'business'::text) AND (subject_type = 'organization'::text)) OR ((verification_type = 'listing'::text) AND (subject_type = ANY (ARRAY['listing'::text, 'property'::text]))))"},
    {"name": "verification_case_check1", "expression": "((verification_type <> 'student'::text) OR ((institution IS NOT NULL) AND (btrim(institution) <> ''::text)))"},
    {"name": "verification_case_check2", "expression": "((status <> 'approved'::text) OR (expires_at IS NOT NULL))"},
    {"name": "verification_case_check3", "expression": "((expires_at IS NULL) OR (expires_at > submitted_at))"},
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "verification_case_subject_id_ref_idx", "columns": ["subject_id_ref"], "unique": false},
    {"name": "verification_case_requested_by_account_id_ref_idx", "columns": ["requested_by_account_id_ref"], "unique": false},
  ],
};

export const VerificationCaseEntity = new EntitySchema<VerificationCase>(options);
export default VerificationCaseEntity;
