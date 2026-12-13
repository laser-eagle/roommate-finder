import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { TeamRole } from '../models/team_role.js';

const options: EntitySchemaOptions<TeamRole> = {
  name: "TeamRole",
  tableName: "team_role",
  schema: "teams",
  columns: {
    /** Role identifier used to select the associated permission set. */
    team_role_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "team_role_pkey"},
    /** External Organizations identifier defining the organization context. */
    organization_id: {"type": "uuid", "nullable": false},
    /** Role name, such as Leasing Agent, unique within the organization. */
    name: {"type": "text", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "team_role_organization_id_name_key", "columns": ["organization_id", "name"]},
    {"name": "team_role_team_role_id_organization_id_key", "columns": ["team_role_id", "organization_id"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "team_role_organization_id_idx", "columns": ["organization_id"], "unique": false},
  ],
};

/**
 * Defines organization-specific staff roles in `teams.team_role`.
 * Each {@link TeamRole} name is unique within its organization; permissions are stored in separate role-permission records.
 */
export const TeamRoleEntity = new EntitySchema<TeamRole>(options);
export default TeamRoleEntity;
