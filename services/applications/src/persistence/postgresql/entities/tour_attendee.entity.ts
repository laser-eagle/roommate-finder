import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { TourAttendee } from '../models/tour_attendee.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<TourAttendee> = {
  name: "TourAttendee",
  tableName: "tour_attendee",
  schema: "applications",
  columns: {
    attendee_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "tour_attendee_pkey"},
    appointment_id: {"type": "uuid", "nullable": false},
    account_id_ref: {"type": "uuid", "nullable": false},
    response_status: {"type": "text", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "tour_attendee_appointment_id_account_id_ref_key", "columns": ["appointment_id", "account_id_ref"]},
    {"name": "tour_attendee_attendee_id_appointment_id_key", "columns": ["attendee_id", "appointment_id"]},
  ],
  foreignKeys: [
    {"name": "tour_attendee_appointment_id_fkey", "target": "TourAppointment", "columnNames": ["appointment_id"], "referencedColumnNames": ["appointment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "tour_attendee_appointment_id_idx", "columns": ["appointment_id"], "unique": false},
    {"name": "tour_attendee_account_id_ref_idx", "columns": ["account_id_ref"], "unique": false},
  ],
};

export const TourAttendeeEntity = new EntitySchema<TourAttendee>(options);
export default TourAttendeeEntity;
