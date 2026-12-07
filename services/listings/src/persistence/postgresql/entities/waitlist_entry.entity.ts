import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { WaitlistEntry } from '../models/waitlist_entry.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<WaitlistEntry> = {
  name: "WaitlistEntry",
  tableName: "waitlist_entry",
  schema: "listings",
  columns: {
    waitlist_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "waitlist_entry_pkey"},
    property_id: {"type": "uuid", "nullable": false},
    unit_id: {"type": "uuid", "nullable": true},
    room_id: {"type": "uuid", "nullable": true},
    applicant_account_id_ref: {"type": "uuid", "nullable": false},
    status: {"type": "text", "nullable": false},
    priority: {"type": "integer", "nullable": false},
    requested_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "waitlist_entry_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "waitlist_entry_priority_check", "expression": "(priority >= 0)"},
    {"name": "waitlist_entry_check", "expression": "((room_id IS NULL) OR (unit_id IS NOT NULL))"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "waitlist_entry_context_3", "target": "HousingUnit", "columnNames": ["unit_id", "property_id"], "referencedColumnNames": ["unit_id", "property_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "waitlist_entry_context_4", "target": "Room", "columnNames": ["room_id", "unit_id"], "referencedColumnNames": ["room_id", "unit_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "waitlist_entry_property_id_fkey", "target": "Property", "columnNames": ["property_id"], "referencedColumnNames": ["property_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "waitlist_entry_room_id_fkey", "target": "Room", "columnNames": ["room_id"], "referencedColumnNames": ["room_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "waitlist_entry_unit_id_fkey", "target": "HousingUnit", "columnNames": ["unit_id"], "referencedColumnNames": ["unit_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "waitlist_entry_property_id_idx", "columns": ["property_id"], "unique": false},
    {"name": "waitlist_entry_unit_id_idx", "columns": ["unit_id"], "unique": false},
    {"name": "waitlist_entry_room_id_idx", "columns": ["room_id"], "unique": false},
    {"name": "waitlist_entry_applicant_account_id_ref_idx", "columns": ["applicant_account_id_ref"], "unique": false},
    {"name": "waitlist_one_active_target", "columns": ["applicant_account_id_ref", "property_id", "room_id", "unit_id"], "unique": true, "where": "(status = 'active'::text)", "synchronize": false},
  ],
};

export const WaitlistEntryEntity = new EntitySchema<WaitlistEntry>(options);
export default WaitlistEntryEntity;
