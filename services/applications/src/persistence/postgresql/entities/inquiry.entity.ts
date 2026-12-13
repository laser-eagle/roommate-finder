import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Inquiry } from '../models/inquiry.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Inquiry> = {
  name: "Inquiry",
  tableName: "inquiry",
  schema: "applications",
  columns: {
    inquiry_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "inquiry_pkey"},
    prospect_id: {"type": "uuid", "nullable": false},
    sender_account_id_ref: {"type": "uuid", "nullable": false},
    conversation_id_ref: {"type": "uuid", "nullable": true},
    subject: {"type": "text", "nullable": false},
    received_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "inquiry_prospect_id_fkey", "target": "Prospect", "columnNames": ["prospect_id"], "referencedColumnNames": ["prospect_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "inquiry_prospect_id_idx", "columns": ["prospect_id"], "unique": false},
    {"name": "inquiry_sender_account_id_ref_idx", "columns": ["sender_account_id_ref"], "unique": false},
    {"name": "inquiry_conversation_id_ref_idx", "columns": ["conversation_id_ref"], "unique": false},
  ],
};

export const InquiryEntity = new EntitySchema<Inquiry>(options);
export default InquiryEntity;
