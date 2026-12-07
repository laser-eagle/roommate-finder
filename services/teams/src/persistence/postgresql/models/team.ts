/** A named group within an organization. */
export interface Team {
  /** Stable identifier of this team. */
  team_id: string;
  /** External Organizations identifier defining the organization context. */
  organization_id: string;
  /** Team name, unique within the organization. */
  name: string;
  /** Current lifecycle state used to determine whether this record is active or usable. */
  status: string;
  /** Time this record was first created. */
  created_at: Date;
}
/** Values required to create a Team. */
export type NewTeam = Team;
