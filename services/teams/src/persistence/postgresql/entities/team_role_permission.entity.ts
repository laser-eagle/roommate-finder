import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { TeamRolePermission } from '../models/team_role_permission.js';

const options: EntitySchemaOptions<TeamRolePermission> = {
  name: "TeamRolePermission",
  tableName: "team_role_permission",
  schema: "teams",
  columns: {
    /** Role identifier used to select the associated permission set. */
    team_role_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "team_role_permission_pkey"},
    /** Stable permission code identifying a capability granted by a role. */
    permission_code: {"type": "text", "nullable": false, "primary": true, "primaryKeyConstraintName": "team_role_permission_pkey"},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "team_role_permission_team_role_id_fkey", "target": "TeamRole", "columnNames": ["team_role_id"], "referencedColumnNames": ["team_role_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "team_role_permission_permission_code_fkey", "target": "Permission", "columnNames": ["permission_code"], "referencedColumnNames": ["permission_code"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
  ],
};

/**
 * Associates staff roles with capabilities in `teams.team_role_permission`.
 * The composite role-and-permission key prevents duplicate capability entries for a role.
 */
export const TeamRolePermissionEntity = new EntitySchema<TeamRolePermission>(options);
export default TeamRolePermissionEntity;
