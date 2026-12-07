import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { OccupancyRecord } from '../models/occupancy_record.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<OccupancyRecord> = {
  name: "OccupancyRecord",
  tableName: "occupancy_record",
  schema: "listings",
  columns: {
    occupancy_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "occupancy_record_pkey"},
    unit_id: {"type": "uuid", "nullable": false},
    room_id: {"type": "uuid", "nullable": true},
    resident_account_id_ref: {"type": "uuid", "nullable": false},
    household_id_ref: {"type": "uuid", "nullable": true},
    lease_id_ref: {"type": "uuid", "nullable": true},
    move_in_date: {"type": "date", "nullable": false},
    notice_given_on: {"type": "date", "nullable": true},
    move_out_date: {"type": "date", "nullable": true},
  },
  checks: [
    {"name": "occupancy_record_check", "expression": "((move_out_date IS NULL) OR (move_out_date >= move_in_date))"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "occupancy_record_context_2", "target": "Room", "columnNames": ["room_id", "unit_id"], "referencedColumnNames": ["room_id", "unit_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "occupancy_record_room_id_fkey", "target": "Room", "columnNames": ["room_id"], "referencedColumnNames": ["room_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "occupancy_record_unit_id_fkey", "target": "HousingUnit", "columnNames": ["unit_id"], "referencedColumnNames": ["unit_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "occupancy_record_unit_id_idx", "columns": ["unit_id"], "unique": false},
    {"name": "occupancy_record_room_id_idx", "columns": ["room_id"], "unique": false},
    {"name": "occupancy_record_resident_account_id_ref_idx", "columns": ["resident_account_id_ref"], "unique": false},
    {"name": "occupancy_record_household_id_ref_idx", "columns": ["household_id_ref"], "unique": false},
    {"name": "occupancy_record_lease_id_ref_idx", "columns": ["lease_id_ref"], "unique": false},
  ],
};

export const OccupancyRecordEntity = new EntitySchema<OccupancyRecord>(options);
export default OccupancyRecordEntity;
