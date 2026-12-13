import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { DataDeletionRequest } from '../models/data_deletion_request.js';

const options: EntitySchemaOptions<DataDeletionRequest> = {
  name: "DataDeletionRequest",
  tableName: "data_deletion_request",
  schema: "user_requests",
  columns: {
    /** Identifier of the deletion request whose progress is being tracked. */
    deletion_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "data_deletion_request_pkey"},
    /** Stable identifier used to associate account settings and activity with a person. */
    account_id: {"type": "uuid", "nullable": false},
    /** Current lifecycle state used to determine whether this record is active or usable. */
    status: {"type": "text", "nullable": false},
    /** Time the account deletion was requested. */
    requested_at: {"type": "timestamp with time zone", "nullable": false},
    /** Time deletion processing finished; null while the request is unfinished. */
    completed_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "data_deletion_request_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "data_deletion_request_account_id_idx", "columns": ["account_id"], "unique": false},
    {"name": "deletion_one_open", "columns": ["account_id"], "unique": true, "where": "(completed_at IS NULL)"},
  ],
};

/**
 * Tracks account-wide deletion requests in `user_requests.data_deletion_request`.
 * A partial unique index permits only one unfinished {@link DataDeletionRequest} per account.
 */
export const DataDeletionRequestEntity = new EntitySchema<DataDeletionRequest>(options);
export default DataDeletionRequestEntity;
