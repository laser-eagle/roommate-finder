import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { CalendarInvitation } from '../models/calendar_invitation.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<CalendarInvitation> = {
  name: "CalendarInvitation",
  tableName: "calendar_invitation",
  schema: "applications",
  columns: {
    invitation_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "calendar_invitation_pkey"},
    appointment_id: {"type": "uuid", "nullable": false},
    attendee_id: {"type": "uuid", "nullable": false},
    calendar_uid: {"type": "text", "nullable": false},
    sequence: {"type": "integer", "nullable": false},
    status: {"type": "text", "nullable": false},
    updated_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "calendar_invitation_sequence_check", "expression": "(sequence >= 0)"},
    {"name": "calendar_invitation_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "calendar_invitation_calendar_uid_key", "columns": ["calendar_uid"]},
  ],
  foreignKeys: [
    {"name": "calendar_invitation_appointment_id_fkey", "target": "TourAppointment", "columnNames": ["appointment_id"], "referencedColumnNames": ["appointment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "calendar_invitation_attendee_id_fkey", "target": "TourAttendee", "columnNames": ["attendee_id"], "referencedColumnNames": ["attendee_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "calendar_invitation_context_7", "target": "TourAttendee", "columnNames": ["attendee_id", "appointment_id"], "referencedColumnNames": ["attendee_id", "appointment_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "calendar_invitation_appointment_id_idx", "columns": ["appointment_id"], "unique": false},
    {"name": "calendar_invitation_attendee_id_idx", "columns": ["attendee_id"], "unique": false},
  ],
};

export const CalendarInvitationEntity = new EntitySchema<CalendarInvitation>(options);
export default CalendarInvitationEntity;
