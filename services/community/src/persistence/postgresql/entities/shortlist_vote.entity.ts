import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ShortlistVote } from '../models/shortlist_vote.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ShortlistVote> = {
  name: "ShortlistVote",
  tableName: "shortlist_vote",
  schema: "community",
  columns: {
    item_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "shortlist_vote_pkey"},
    member_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "shortlist_vote_pkey"},
    vote_value: {"type": "integer", "nullable": false},
    updated_at: {"type": "timestamp with time zone", "nullable": false},
    shared_search_id: {"type": "uuid", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "shortlist_vote_context_3", "target": "ShortlistItem", "columnNames": ["item_id", "shared_search_id"], "referencedColumnNames": ["item_id", "shared_search_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shortlist_vote_context_4", "target": "SharedSearchMember", "columnNames": ["member_id", "shared_search_id"], "referencedColumnNames": ["member_id", "shared_search_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shortlist_vote_item_id_fkey", "target": "ShortlistItem", "columnNames": ["item_id"], "referencedColumnNames": ["item_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "shortlist_vote_member_id_fkey", "target": "SharedSearchMember", "columnNames": ["member_id"], "referencedColumnNames": ["member_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
  ],
};

export const ShortlistVoteEntity = new EntitySchema<ShortlistVote>(options);
export default ShortlistVoteEntity;
