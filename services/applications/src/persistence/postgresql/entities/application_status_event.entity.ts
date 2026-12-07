import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ApplicationStatusEvent } from '../models/application_status_event.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ApplicationStatusEvent> = {
  name: "ApplicationStatusEvent",
  tableName: "application_status_event",
  schema: "applications",
  columns: {
    event_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "application_status_event_pkey"},
    application_id: {"type": "uuid", "nullable": false},
    actor_account_id_ref: {"type": "uuid", "nullable": false},
    from_status: {"type": "text", "nullable": true},
    to_status: {"type": "text", "nullable": false},
    reason: {"type": "text", "nullable": true},
    occurred_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "application_status_event_application_id_fkey", "target": "RentalApplication", "columnNames": ["application_id"], "referencedColumnNames": ["application_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "application_status_event_application_id_idx", "columns": ["application_id"], "unique": false},
    {"name": "application_status_event_actor_account_id_ref_idx", "columns": ["actor_account_id_ref"], "unique": false},
  ],
};

export const ApplicationStatusEventEntity = new EntitySchema<ApplicationStatusEvent>(options);
export default ApplicationStatusEventEntity;
