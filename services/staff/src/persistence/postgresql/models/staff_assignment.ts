
/**
 * A team role assigned to an organization member for an organization or a specific property.
 * Membership and role must share an organization; property references point to inventory owned by Listings.
 */
export interface StaffAssignment {
  /** Stable identifier for a staff role and its access scope. */
  assignment_id: string;
  /** External Organizations membership identifier identifying the participating account. */
  membership_id: string;
  /** External Teams role identifier defining the assigned capabilities. */
  team_role_id: string;
  /** Access scope: organization for all organizational access, or property for one property. */
  scope_type: string;
  /** External Listings property identifier required for property scope; null for organization scope. */
  property_id_ref: string | null;
  /** External Organizations identifier defining the organization context. */
  organization_id: string;
}
/**
 * Insert values for a {@link StaffAssignment}. Organization scope permits an omitted property reference; property scope requires one.
 */
export type NewStaffAssignment = Omit<StaffAssignment, 'property_id_ref'> & Partial<Pick<StaffAssignment, 'property_id_ref'>>;
