
/**
 * An organization-defined staff role, such as Leasing Agent or Maintenance.
 * TeamRolePermission defines its capabilities, and StaffAssignment gives it an organization or property scope.
 */
export interface TeamRole {
  /** Role identifier used to select the associated permission set. */
  team_role_id: string;
  /** External Organizations identifier defining the organization context. */
  organization_id: string;
  /** Role name, such as Leasing Agent, unique within the organization. */
  name: string;
}
/**
 * Insert values for a {@link TeamRole}, with a name scoped to its owning organization.
 */
export type NewTeamRole = TeamRole;
