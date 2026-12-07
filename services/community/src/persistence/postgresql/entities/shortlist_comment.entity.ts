import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ShortlistComment } from '../models/shortlist_comment.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ShortlistComment> = {
  name: "ShortlistComment",
  tableName: "shortlist_comment",
  schema: "community",
  columns: {
    comment_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "shortlist_comment_pkey"},
    item_id: {"type": "uuid", "nullable": false},
    author_member_id: {"type": "uuid", "nullable": false},
    body: {"type": "text", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
    shared_search_id: {"type": "uuid", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "shortlist_comment_author_member_id_fkey", "target": "SharedSearchMember", "columnNames": ["author_member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shortlist_comment_context_1", "target": "ShortlistItem", "columnNames": ["item_id", "shared_search_id"], "referencedColumnNames": ["item_id", "shared_search_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shortlist_comment_context_2", "target": "SharedSearchMember", "columnNames": ["author_member_id", "shared_search_id"], "referencedColumnNames": ["member_id", "shared_search_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shortlist_comment_item_id_fkey", "target": "ShortlistItem", "columnNames": ["item_id"], "referencedColumnNames": ["item_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "shortlist_comment_item_id_idx", "columns": ["item_id"], "unique": false},
    {"name": "shortlist_comment_author_member_id_idx", "columns": ["author_member_id"], "unique": false},
  ],
};

export const ShortlistCommentEntity = new EntitySchema<ShortlistComment>(options);
export default ShortlistCommentEntity;
