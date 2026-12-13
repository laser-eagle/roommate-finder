/** An organization membership assigned to a team and role. */
export interface TeamMember {
  /** Identifier of the team to which the membership belongs. */
  team_id: string;
  /** External Organizations membership identifier identifying the participating account. */
  membership_id: string;
  /** External Organizations identifier defining the organization context. */
  organization_id: string;
  /** Role identifier used to select the associated permission set. */
  team_role_id: string;
  /** Current lifecycle state used to determine whether this record is active or usable. */
  status: string;
  /** Time the membership began. */
  joined_at: Date;
}
/** Values required to create a TeamMember. */
export type NewTeamMember = TeamMember;
