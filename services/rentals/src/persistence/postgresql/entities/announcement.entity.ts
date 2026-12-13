import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Announcement } from '../models/announcement.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Announcement> = {
  name: "Announcement",
  tableName: "announcement",
  schema: "rentals",
  columns: {
    announcement_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "announcement_pkey"},
    property_id_ref: {"type": "uuid", "nullable": false},
    building_id_ref: {"type": "uuid", "nullable": true},
    author_account_id_ref: {"type": "uuid", "nullable": false},
    title: {"type": "text", "nullable": false},
    body: {"type": "text", "nullable": false},
    published_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "announcement_property_id_ref_idx", "columns": ["property_id_ref"], "unique": false},
    {"name": "announcement_building_id_ref_idx", "columns": ["building_id_ref"], "unique": false},
    {"name": "announcement_author_account_id_ref_idx", "columns": ["author_account_id_ref"], "unique": false},
  ],
};

export const AnnouncementEntity = new EntitySchema<Announcement>(options);
export default AnnouncementEntity;
