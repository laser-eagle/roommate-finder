import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ProspectStageEvent } from '../models/prospect_stage_event.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ProspectStageEvent> = {
  name: "ProspectStageEvent",
  tableName: "prospect_stage_event",
  schema: "applications",
  columns: {
    event_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "prospect_stage_event_pkey"},
    prospect_id: {"type": "uuid", "nullable": false},
    from_stage: {"type": "text", "nullable": true},
    to_stage: {"type": "text", "nullable": false},
    actor_account_id_ref: {"type": "uuid", "nullable": true},
    source_event_id: {"type": "text", "nullable": false},
    occurred_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "prospect_stage_event_source_event_id_key", "columns": ["source_event_id"]},
  ],
  foreignKeys: [
    {"name": "prospect_stage_event_prospect_id_fkey", "target": "Prospect", "columnNames": ["prospect_id"], "referencedColumnNames": ["prospect_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "prospect_stage_event_prospect_id_idx", "columns": ["prospect_id"], "unique": false},
    {"name": "prospect_stage_event_actor_account_id_ref_idx", "columns": ["actor_account_id_ref"], "unique": false},
  ],
};

export const ProspectStageEventEntity = new EntitySchema<ProspectStageEvent>(options);
export default ProspectStageEventEntity;
