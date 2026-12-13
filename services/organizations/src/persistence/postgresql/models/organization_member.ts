
/**
 * An account's membership lifecycle within an organization.
 * The membership connects the account to staff assignments and records when participation begins or ends.
 */
export interface OrganizationMember {
  /** Stable identifier of this account’s membership in an organization. */
  membership_id: string;
  /** Organization to which this account membership belongs. */
  organization_id: string;
  /** External Accounts identifier of the organization member. */
  account_id: string;
  /** Current lifecycle state used to determine whether this record is active or usable. */
  status: string;
  /** Time the membership began. */
  joined_at: Date;
  /** Time the membership ended; null while it has no recorded end. */
  ended_at: Date | null;
}
/**
 * Insert values for an {@link OrganizationMember}; the membership end timestamp can remain unset.
 */
export type NewOrganizationMember = Omit<OrganizationMember, 'ended_at'> & Partial<Pick<OrganizationMember, 'ended_at'>>;
