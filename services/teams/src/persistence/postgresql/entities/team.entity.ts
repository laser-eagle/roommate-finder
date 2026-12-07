import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Team } from '../models/team.js';

const options: EntitySchemaOptions<Team> = {
  "name": "Team",
  "tableName": "team",
  "schema": "teams",
  "columns": {
    /** Stable identifier of this team. */
    "team_id": {
      "type": "uuid",
      "primary": true
    },
    /** External Organizations identifier defining the organization context. */
    "organization_id": {
      "type": "uuid"
    },
    /** Team name, unique within the organization. */
    "name": {
      "type": "text"
    },
    /** Current lifecycle state used to determine whether this record is active or usable. */
    "status": {
      "type": "text"
    },
    /** Time this record was first created. */
    "created_at": {
      "type": "timestamp with time zone"
    }
  },
  "uniques": [
    {
      "name": "team_context",
      "columns": [
        "team_id",
        "organization_id"
      ]
    },
    {
      "name": "team_name",
      "columns": [
        "organization_id",
        "name"
      ]
    }
  ],
  "foreignKeys": []
};

/** Stores a named group within an organization. */
export const TeamEntity = new EntitySchema<Team>(options);
export default TeamEntity;
