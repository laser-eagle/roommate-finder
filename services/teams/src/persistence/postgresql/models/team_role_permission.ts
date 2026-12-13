
/**
 * The inclusion of one permission in an organization-defined team role.
 * Separates a role's capabilities from the staff members and scopes assigned to that role.
 */
export interface TeamRolePermission {
  /** Role identifier used to select the associated permission set. */
  team_role_id: string;
  /** Stable permission code identifying a capability granted by a role. */
  permission_code: string;
}
/**
 * Insert values for a {@link TeamRolePermission} link, identified by team role ID and permission code.
 */
export type NewTeamRolePermission = TeamRolePermission;
