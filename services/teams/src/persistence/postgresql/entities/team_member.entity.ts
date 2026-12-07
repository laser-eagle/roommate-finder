import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { TeamMember } from '../models/team_member.js';

const options: EntitySchemaOptions<TeamMember> = {
  "name": "TeamMember",
  "tableName": "team_member",
  "schema": "teams",
  "columns": {
    /** Identifier of the team to which the membership belongs. */
    "team_id": {
      "type": "uuid",
      "primary": true
    },
    /** External Organizations membership identifier identifying the participating account. */
    "membership_id": {
      "type": "uuid",
      "primary": true
    },
    /** External Organizations identifier defining the organization context. */
    "organization_id": {
      "type": "uuid"
    },
    /** Role identifier used to select the associated permission set. */
    "team_role_id": {
      "type": "uuid"
    },
    /** Current lifecycle state used to determine whether this record is active or usable. */
    "status": {
      "type": "text"
    },
    /** Time the membership began. */
    "joined_at": {
      "type": "timestamp with time zone"
    }
  },
  "foreignKeys": [
    {
      "name": "team_member_team",
      "target": "Team",
      "columnNames": [
        "team_id",
        "organization_id"
      ],
      "referencedColumnNames": [
        "team_id",
        "organization_id"
      ]
    },
    {
      "name": "team_member_role",
      "target": "TeamRole",
      "columnNames": [
        "team_role_id",
        "organization_id"
      ],
      "referencedColumnNames": [
        "team_role_id",
        "organization_id"
      ]
    }
  ]
};

/** Stores an organization member participating in a team with a role. */
export const TeamMemberEntity = new EntitySchema<TeamMember>(options);
export default TeamMemberEntity;
