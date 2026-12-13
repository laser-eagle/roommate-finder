import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ProfileReference } from '../models/profile_reference.js';

const options:EntitySchemaOptions<ProfileReference> = {
  "name": "ProfileReference",
  "tableName": "profile_reference",
  "schema": "profiles",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "profile_reference_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "author_account_uuid": {
      "type": "uuid",
      "nullable": false
    },
    "subject_account_uuid": {
      "type": "uuid",
      "nullable": false
    },
    "relationship_type": {
      "type": "text",
      "nullable": false
    },
    "body": {
      "type": "text",
      "nullable": false
    },
    "moderation_status": {
      "type": "text",
      "nullable": false
    },
    "created_at": {
      "type": "timestamp with time zone",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "profile_reference_body_check",
      "expression": "length(btrim(body)) > 0"
    },
    {
      "name": "profile_reference_relationship_check",
      "expression": "length(btrim(relationship_type)) > 0"
    },
    {
      "name": "profile_reference_check",
      "expression": "(author_account_uuid <> subject_account_uuid)"
    }
  ],
  "uniques": [
    {
      "name": "profile_reference_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "foreignKeys": [],
  "indices": [
    {
      "name": "profile_reference_author_account_uuid_idx",
      "columns": [
        "author_account_uuid"
      ],
      "unique": false
    },
    {
      "name": "profile_reference_subject_account_uuid_idx",
      "columns": [
        "subject_account_uuid"
      ],
      "unique": false
    }
  ]
};

export const ProfileReferenceEntity = new EntitySchema<ProfileReference>(options);
export default ProfileReferenceEntity;
