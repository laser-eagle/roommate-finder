import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { CommunityGroup } from '../models/community_group.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<CommunityGroup> = {
  name: "CommunityGroup",
  tableName: "community_group",
  schema: "community",
  columns: {
    group_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "community_group_pkey"},
    created_by_account_id_ref: {"type": "uuid", "nullable": false},
    name: {"type": "text", "nullable": false},
    visibility: {"type": "text", "nullable": false},
    group_type: {"type": "text", "nullable": false},
    location: {"type": "text", "nullable": true},
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "community_group_created_by_account_id_ref_idx", "columns": ["created_by_account_id_ref"], "unique": false},
  ],
};

export const CommunityGroupEntity = new EntitySchema<CommunityGroup>(options);
export default CommunityGroupEntity;
