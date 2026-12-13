import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { VerificationEvidence } from '../models/verification_evidence.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<VerificationEvidence> = {
  name: "VerificationEvidence",
  tableName: "verification_evidence",
  schema: "trust",
  columns: {
    evidence_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "verification_evidence_pkey"},
    verification_id: {"type": "uuid", "nullable": false},
    file_version_id_ref: {"type": "uuid", "nullable": false},
    evidence_kind: {"type": "text", "nullable": false},
    submitted_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "verification_evidence_verification_id_fkey", "target": "VerificationCase", "columnNames": ["verification_id"], "referencedColumnNames": ["verification_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "verification_evidence_verification_id_idx", "columns": ["verification_id"], "unique": false},
    {"name": "verification_evidence_file_version_id_ref_idx", "columns": ["file_version_id_ref"], "unique": false},
  ],
};

export const VerificationEvidenceEntity = new EntitySchema<VerificationEvidence>(options);
export default VerificationEvidenceEntity;
