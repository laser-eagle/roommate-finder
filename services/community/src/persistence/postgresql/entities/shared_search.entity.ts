import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { SharedSearch } from '../models/shared_search.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<SharedSearch> = {
  name: "SharedSearch",
  tableName: "shared_search",
  schema: "community",
  columns: {
    shared_search_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "shared_search_pkey"},
    owner_account_id_ref: {"type": "uuid", "nullable": false},
    search_id_ref: {"type": "uuid", "nullable": true},
    name: {"type": "text", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "shared_search_owner_account_id_ref_idx", "columns": ["owner_account_id_ref"], "unique": false},
    {"name": "shared_search_search_id_ref_idx", "columns": ["search_id_ref"], "unique": false},
  ],
};

export const SharedSearchEntity = new EntitySchema<SharedSearch>(options);
export default SharedSearchEntity;
