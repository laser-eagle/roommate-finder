import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { AnnouncementRecipient } from '../models/announcement_recipient.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<AnnouncementRecipient> = {
  name: "AnnouncementRecipient",
  tableName: "announcement_recipient",
  schema: "rentals",
  columns: {
    announcement_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "announcement_recipient_pkey"},
    account_id_ref: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "announcement_recipient_pkey"},
    occupancy_id_ref: {"type": "uuid", "nullable": false},
    read_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "announcement_recipient_announcement_id_fkey", "target": "Announcement", "columnNames": ["announcement_id"], "referencedColumnNames": ["announcement_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "announcement_recipient_occupancy_id_ref_idx", "columns": ["occupancy_id_ref"], "unique": false},
  ],
};

export const AnnouncementRecipientEntity = new EntitySchema<AnnouncementRecipient>(options);
export default AnnouncementRecipientEntity;
