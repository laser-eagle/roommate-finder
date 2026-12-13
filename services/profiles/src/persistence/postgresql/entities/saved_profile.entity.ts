import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { SavedProfile } from '../models/saved_profile.js';

const options:EntitySchemaOptions<SavedProfile> = {
  "name": "SavedProfile",
  "tableName": "saved_profile",
  "schema": "profiles",
  "columns": {
    "owner_account_uuid": {
      "type": "uuid",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "saved_profile_pkey"
    },
    "subject_account_uuid": {
      "type": "uuid",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "saved_profile_pkey"
    },
    "private_note": {
      "type": "text",
      "nullable": true
    },
    "labels": {
      "type": "jsonb",
      "nullable": false
    },
    "saved_at": {
      "type": "timestamp with time zone",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "saved_profile_labels_array",
      "expression": "jsonb_typeof(labels) = 'array'"
    }
  ],
  "uniques": [],
  "foreignKeys": [],
  "indices": []
};

export const SavedProfileEntity = new EntitySchema<SavedProfile>(options);
export default SavedProfileEntity;
