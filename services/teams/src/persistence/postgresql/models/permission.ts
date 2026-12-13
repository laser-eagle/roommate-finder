
/**
 * A named capability that can be included in an organization's staff roles.
 * TeamRolePermission links the capability to roles; staff assignments determine who can use it and within which scope.
 */
export interface Permission {
  /** Stable permission code identifying a capability granted by a role. */
  permission_code: string;
  /** Human-readable explanation of this role or permission. */
  description: string;
}
/**
 * Insert values for a {@link Permission} catalog entry, including its stable capability code.
 */
export type NewPermission = Permission;
