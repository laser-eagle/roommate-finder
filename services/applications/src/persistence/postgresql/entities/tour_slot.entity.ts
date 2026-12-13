import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { TourSlot } from '../models/tour_slot.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<TourSlot> = {
  name: "TourSlot",
  tableName: "tour_slot",
  schema: "applications",
  columns: {
    slot_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "tour_slot_pkey"},
    listing_id_ref: {"type": "uuid", "nullable": false},
    host_account_id_ref: {"type": "uuid", "nullable": false},
    starts_at: {"type": "timestamp with time zone", "nullable": false},
    ends_at: {"type": "timestamp with time zone", "nullable": false},
    capacity: {"type": "integer", "nullable": false},
    tour_type: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
  },
  checks: [
    {"name": "tour_slot_capacity_check", "expression": "(capacity >= 0)"},
    {"name": "tour_slot_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "tour_slot_check", "expression": "(ends_at > starts_at)"},
    {"name": "tour_slot_capacity_check1", "expression": "(capacity > 0)"},
  ],
  uniques: [
    {"name": "tour_slot_slot_id_listing_id_ref_key", "columns": ["slot_id", "listing_id_ref"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "tour_slot_listing_id_ref_idx", "columns": ["listing_id_ref"], "unique": false},
    {"name": "tour_slot_host_account_id_ref_idx", "columns": ["host_account_id_ref"], "unique": false},
  ],
};

export const TourSlotEntity = new EntitySchema<TourSlot>(options);
export default TourSlotEntity;
