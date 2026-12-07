import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ApplicationReview } from '../models/application_review.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ApplicationReview> = {
  name: "ApplicationReview",
  tableName: "application_review",
  schema: "applications",
  columns: {
    review_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "application_review_pkey"},
    application_id: {"type": "uuid", "nullable": false},
    reviewer_account_id_ref: {"type": "uuid", "nullable": false},
    outcome: {"type": "text", "nullable": false},
    feedback: {"type": "text", "nullable": false},
    reviewed_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "application_review_review_id_application_id_key", "columns": ["review_id", "application_id"]},
  ],
  foreignKeys: [
    {"name": "application_review_application_id_fkey", "target": "RentalApplication", "columnNames": ["application_id"], "referencedColumnNames": ["application_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "application_review_application_id_idx", "columns": ["application_id"], "unique": false},
    {"name": "application_review_reviewer_account_id_ref_idx", "columns": ["reviewer_account_id_ref"], "unique": false},
  ],
};

export const ApplicationReviewEntity = new EntitySchema<ApplicationReview>(options);
export default ApplicationReviewEntity;
