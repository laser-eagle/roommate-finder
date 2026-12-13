import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { GroupMember } from '../models/group_member.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<GroupMember> = {
  name: "GroupMember",
  tableName: "group_member",
  schema: "community",
  columns: {
    group_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "group_member_pkey"},
    account_id_ref: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "group_member_pkey"},
    membership_role: {"type": "text", "nullable": false},
    status: {"type": "text", "nullable": false},
    joined_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "group_member_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "group_member_group_id_fkey", "target": "CommunityGroup", "columnNames": ["group_id"], "referencedColumnNames": ["group_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
  ],
};

export const GroupMemberEntity = new EntitySchema<GroupMember>(options);
export default GroupMemberEntity;
