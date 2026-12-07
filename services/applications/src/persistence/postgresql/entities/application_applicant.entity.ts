import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ApplicationApplicant } from '../models/application_applicant.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ApplicationApplicant> = {
  name: "ApplicationApplicant",
  tableName: "application_applicant",
  schema: "applications",
  columns: {
    application_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "application_applicant_pkey"},
    account_id_ref: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "application_applicant_pkey"},
    snapshot_id_ref: {"type": "uuid", "nullable": false},
    participation_role: {"type": "text", "nullable": false},
    consented_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "application_applicant_application_id_fkey", "target": "RentalApplication", "columnNames": ["application_id"], "referencedColumnNames": ["application_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "application_applicant_snapshot_id_ref_idx", "columns": ["snapshot_id_ref"], "unique": false},
  ],
};

export const ApplicationApplicantEntity = new EntitySchema<ApplicationApplicant>(options);
export default ApplicationApplicantEntity;
