import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { TourAppointment } from '../models/tour_appointment.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<TourAppointment> = {
  name: "TourAppointment",
  tableName: "tour_appointment",
  schema: "applications",
  columns: {
    appointment_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "tour_appointment_pkey"},
    slot_id: {"type": "uuid", "nullable": false},
    prospect_id: {"type": "uuid", "nullable": true},
    requested_by_account_id_ref: {"type": "uuid", "nullable": false},
    operation_key: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    version: {"type": "integer", "nullable": false},
    listing_id_ref: {"type": "uuid", "nullable": false},
  },
  checks: [
    {"name": "tour_appointment_operation_key_check", "expression": "(length(btrim(operation_key)) > 0)"},
    {"name": "tour_appointment_status_check", "expression": "(length(btrim(status)) > 0)"},
    {"name": "tour_appointment_version_check", "expression": "(version >= 1)"},
  ],
  uniques: [
    {"name": "tour_appointment_operation_key_key", "columns": ["operation_key"]},
  ],
  foreignKeys: [
    {"name": "tour_appointment_slot_id_fkey", "target": "TourSlot", "columnNames": ["slot_id"], "referencedColumnNames": ["slot_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "tour_appointment_prospect_id_fkey", "target": "Prospect", "columnNames": ["prospect_id"], "referencedColumnNames": ["prospect_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "tour_appointment_context_5", "target": "TourSlot", "columnNames": ["slot_id", "listing_id_ref"], "referencedColumnNames": ["slot_id", "listing_id_ref"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "tour_appointment_context_6", "target": "Prospect", "columnNames": ["prospect_id", "listing_id_ref"], "referencedColumnNames": ["prospect_id", "listing_id_ref"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "tour_appointment_slot_id_idx", "columns": ["slot_id"], "unique": false},
    {"name": "tour_appointment_prospect_id_idx", "columns": ["prospect_id"], "unique": false},
    {"name": "tour_appointment_requested_by_account_id_ref_idx", "columns": ["requested_by_account_id_ref"], "unique": false},
    {"name": "tour_appointment_listing_id_ref_idx", "columns": ["listing_id_ref"], "unique": false},
  ],
};

export const TourAppointmentEntity = new EntitySchema<TourAppointment>(options);
export default TourAppointmentEntity;
