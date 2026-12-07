import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Connection } from '../models/connection.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Connection> = {
  name: "Connection",
  tableName: "connection",
  schema: "community",
  columns: {
    connection_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "connection_pkey"},
    account_a_id_ref: {"type": "uuid", "nullable": false},
    account_b_id_ref: {"type": "uuid", "nullable": false},
    requested_by_account_id_ref: {"type": "uuid", "nullable": false},
    status: {"type": "text", "nullable": false},
    requested_at: {"type": "timestamp with time zone", "nullable": false},
    accepted_at: {"type": "timestamp with time zone", "nullable": true},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "connection_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "connection_version_check", "expression": "(version >= 1)"},
    {"name": "connection_check", "expression": "(account_a_id_ref < account_b_id_ref)"},
    {"name": "connection_check1", "expression": "((requested_by_account_id_ref = account_a_id_ref) OR (requested_by_account_id_ref = account_b_id_ref))"},
  ],
  uniques: [
    {"name": "connection_account_a_id_ref_account_b_id_ref_key", "columns": ["account_a_id_ref", "account_b_id_ref"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "connection_account_a_id_ref_idx", "columns": ["account_a_id_ref"], "unique": false},
    {"name": "connection_account_b_id_ref_idx", "columns": ["account_b_id_ref"], "unique": false},
    {"name": "connection_requested_by_account_id_ref_idx", "columns": ["requested_by_account_id_ref"], "unique": false},
  ],
};

export const ConnectionEntity = new EntitySchema<Connection>(options);
export default ConnectionEntity;
