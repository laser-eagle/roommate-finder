import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { CompatibilityProfile } from '../models/compatibility_profile.js';

const options:EntitySchemaOptions<CompatibilityProfile> = {
  "name": "CompatibilityProfile",
  "tableName": "compatibility_profile",
  "schema": "profiles",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "compatibility_profile_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "account_uuid": {
      "type": "uuid",
      "nullable": false
    },
    "questionnaire_version": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": false
    },
    "schema_version": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": false
    },
    "version": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": false
    },
    "created_at": {
      "type": "timestamp with time zone",
      "nullable": false,
      "default": () => 'CURRENT_TIMESTAMP'
    },
    "updated_at": {
      "type": "timestamp with time zone",
      "nullable": false,
      "default": () => 'CURRENT_TIMESTAMP'
    }
  },
  "checks": [
    {
      "name": "compatibility_profile_questionnaire_version_check",
      "expression": "questionnaire_version >= 1"
    },
    {
      "name": "compatibility_profile_schema_version_check",
      "expression": "schema_version >= 1"
    },
    {
      "name": "compatibility_profile_version_check",
      "expression": "version >= 1"
    },
    {
      "name": "compatibility_profile_timestamps",
      "expression": "updated_at >= created_at"
    }
  ],
  "uniques": [
    {
      "name": "compatibility_profile_account_key",
      "columns": [
        "account_uuid"
      ]
    },
    {
      "name": "compatibility_profile_version_key",
      "columns": [
        "id",
        "questionnaire_version"
      ]
    },
    {
      "name": "compatibility_profile_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "compatibility_profile_questionnaire_fk",
      "target": "CompatibilityQuestionnaire",
      "columnNames": [
        "questionnaire_version"
      ],
      "referencedColumnNames": [
        "questionnaire_version"
      ],
      "onDelete": "RESTRICT"
    }
  ]
};

export const CompatibilityProfileEntity = new EntitySchema<CompatibilityProfile>(options);
export default CompatibilityProfileEntity;
