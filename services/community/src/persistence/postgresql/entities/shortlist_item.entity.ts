import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ShortlistItem } from '../models/shortlist_item.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ShortlistItem> = {
  name: "ShortlistItem",
  tableName: "shortlist_item",
  schema: "community",
  columns: {
    item_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "shortlist_item_pkey"},
    shared_search_id: {"type": "uuid", "nullable": false},
    listing_id_ref: {"type": "uuid", "nullable": false},
    added_by_member_id: {"type": "uuid", "nullable": false},
    added_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "shortlist_item_shared_search_id_listing_id_ref_key", "columns": ["shared_search_id", "listing_id_ref"]},
    {"name": "shortlist_item_item_id_shared_search_id_key", "columns": ["item_id", "shared_search_id"]},
  ],
  foreignKeys: [
    {"name": "shortlist_item_added_by_member_id_fkey", "target": "SharedSearchMember", "columnNames": ["added_by_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shortlist_item_context_0", "target": "SharedSearchMember", "columnNames": ["added_by_member_id", "shared_search_id"], "referencedColumnNames": ["member_id", "shared_search_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shortlist_item_shared_search_id_fkey", "target": "SharedSearch", "columnNames": ["shared_search_id"], "referencedColumnNames": ["shared_search_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "shortlist_item_shared_search_id_idx", "columns": ["shared_search_id"], "unique": false},
    {"name": "shortlist_item_listing_id_ref_idx", "columns": ["listing_id_ref"], "unique": false},
    {"name": "shortlist_item_added_by_member_id_idx", "columns": ["added_by_member_id"], "unique": false},
  ],
};

export const ShortlistItemEntity = new EntitySchema<ShortlistItem>(options);
export default ShortlistItemEntity;
