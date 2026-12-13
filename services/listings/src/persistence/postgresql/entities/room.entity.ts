import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Room } from '../models/room.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Room> = {
  name: "Room",
  tableName: "room",
  schema: "listings",
  columns: {
    room_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "room_pkey"},
    unit_id: {"type": "uuid", "nullable": false},
    room_label: {"type": "text", "nullable": false},
    occupancy_status: {"type": "text", "nullable": false},
    available_on: {"type": "date", "nullable": true},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "room_version_check", "expression": "(version >= 1)"},
    {"name": "room_occupancy_status_check", "expression": "(occupancy_status = ANY (ARRAY['occupied'::text, 'vacant'::text, 'notice_given'::text]))"},
  ],
  uniques: [
    {"name": "room_unit_id_room_label_key", "columns": ["unit_id", "room_label"]},
    {"name": "room_room_id_unit_id_key", "columns": ["room_id", "unit_id"]},
  ],
  foreignKeys: [
    {"name": "room_unit_id_fkey", "target": "HousingUnit", "columnNames": ["unit_id"], "referencedColumnNames": ["unit_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "room_unit_id_idx", "columns": ["unit_id"], "unique": false},
  ],
};

export const RoomEntity = new EntitySchema<Room>(options);
export default RoomEntity;
