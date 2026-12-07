import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { VerificationReview } from '../models/verification_review.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<VerificationReview> = {
  name: "VerificationReview",
  tableName: "verification_review",
  schema: "trust",
  columns: {
    review_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "verification_review_pkey"},
    verification_id: {"type": "uuid", "nullable": false},
    reviewer_account_id_ref: {"type": "uuid", "nullable": false},
    outcome: {"type": "text", "nullable": false},
    reason_code: {"type": "text", "nullable": false},
    reviewed_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "verification_review_verification_id_fkey", "target": "VerificationCase", "columnNames": ["verification_id"], "referencedColumnNames": ["verification_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "verification_review_verification_id_idx", "columns": ["verification_id"], "unique": false},
    {"name": "verification_review_reviewer_account_id_ref_idx", "columns": ["reviewer_account_id_ref"], "unique": false},
  ],
};

export const VerificationReviewEntity = new EntitySchema<VerificationReview>(options);
export default VerificationReviewEntity;
