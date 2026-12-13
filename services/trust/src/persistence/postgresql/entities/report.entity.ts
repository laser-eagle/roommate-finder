import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Report } from '../models/report.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Report> = {
  name: "Report",
  tableName: "report",
  schema: "trust",
  columns: {
    report_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "report_pkey"},
    case_id: {"type": "uuid", "nullable": true},
    reporter_account_id_ref: {"type": "uuid", "nullable": false},
    target_service: {"type": "text", "nullable": false},
    target_type: {"type": "text", "nullable": false},
    target_id_ref: {"type": "uuid", "nullable": false},
    reason: {"type": "text", "nullable": false},
    details: {"type": "text", "nullable": false},
    submitted_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "report_case_id_fkey", "target": "ModerationCase", "columnNames": ["case_id"], "referencedColumnNames": ["case_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "report_context_0", "target": "ModerationCase", "columnNames": ["case_id", "target_service", "target_type", "target_id_ref"], "referencedColumnNames": ["case_id", "target_service", "target_type", "target_id_ref"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "report_case_id_idx", "columns": ["case_id"], "unique": false},
    {"name": "report_reporter_account_id_ref_idx", "columns": ["reporter_account_id_ref"], "unique": false},
    {"name": "report_target_id_ref_idx", "columns": ["target_id_ref"], "unique": false},
  ],
};

export const ReportEntity = new EntitySchema<Report>(options);
export default ReportEntity;
