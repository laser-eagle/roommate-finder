import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ConnectionEvent } from '../models/connection_event.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ConnectionEvent> = {
  name: "ConnectionEvent",
  tableName: "connection_event",
  schema: "community",
  columns: {
    event_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "connection_event_pkey"},
    connection_id: {"type": "uuid", "nullable": false},
    actor_account_id_ref: {"type": "uuid", "nullable": false},
    event_type: {"type": "text", "nullable": false},
    occurred_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "connection_event_connection_id_fkey", "target": "Connection", "columnNames": ["connection_id"], "referencedColumnNames": ["connection_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "connection_event_connection_id_idx", "columns": ["connection_id"], "unique": false},
    {"name": "connection_event_actor_account_id_ref_idx", "columns": ["actor_account_id_ref"], "unique": false},
  ],
};

export const ConnectionEventEntity = new EntitySchema<ConnectionEvent>(options);
export default ConnectionEventEntity;
