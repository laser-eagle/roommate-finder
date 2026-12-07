import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { DeletionStep } from '../models/deletion_step.js';

const options: EntitySchemaOptions<DeletionStep> = {
  name: "DeletionStep",
  tableName: "deletion_step",
  schema: "user_requests",
  columns: {
    /** Identifier of the deletion request whose progress is being tracked. */
    deletion_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "deletion_step_pkey"},
    /** Service responsible for carrying out this deletion step. */
    owner_service: {"type": "text", "nullable": false, "primary": true, "primaryKeyConstraintName": "deletion_step_pkey"},
    /** Stable idempotency key used to avoid processing the same deletion operation twice. */
    operation_key: {"type": "text", "nullable": false},
    /** Current lifecycle state used to determine whether this record is active or usable. */
    status: {"type": "text", "nullable": false},
    /** Number of processing attempts made for this deletion step. */
    attempt_count: {"type": "integer", "nullable": false},
    /** Reason some data must be retained; null when no retention exception is recorded. */
    retention_reason: {"type": "text", "nullable": true},
    /** Time the responsible service acknowledged the deletion step; null until acknowledged. */
    acknowledged_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "deletion_step_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "deletion_step_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "deletion_step_attempt_count_check", "expression": "(attempt_count >= 0)"},
  ],
  uniques: [
    {"name": "deletion_step_operation_key_key", "columns": ["operation_key"]},
  ],
  foreignKeys: [
    {"name": "deletion_step_deletion_id_fkey", "target": "DataDeletionRequest", "columnNames": ["deletion_id"], "referencedColumnNames": ["deletion_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
  ],
};

/**
 * Persists deletion coordination steps in `user_requests.deletion_step`.
 * The request-and-service key identifies one {@link DeletionStep}; its unique operation key supports idempotent cleanup requests.
 */
export const DeletionStepEntity = new EntitySchema<DeletionStep>(options);
export default DeletionStepEntity;
