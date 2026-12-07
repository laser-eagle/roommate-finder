
/**
 * The identity and lifecycle of an organization that manages housing operations.
 * Memberships link accounts to the organization; Listings owns its property inventory.
 */
export interface Organization {
  /** Stable organization identifier. */
  organization_id: string;
  /** External Accounts identifier of the person who created the organization. */
  created_by_account_id: string;
  /** Organization name displayed to members and other users. */
  name: string;
  /** Current lifecycle state used to determine whether this record is active or usable. */
  status: string;
  /** Time this record was first created. */
  created_at: Date;
}
/**
 * Insert values for an {@link Organization}, including its creating account and initial status.
 */
export type NewOrganization = Organization;
