import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PersonalProfile } from '../models/personal_profile.js';

const options:EntitySchemaOptions<PersonalProfile> = {
  "name": "PersonalProfile",
  "tableName": "personal_profile",
  "schema": "profiles",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "personal_profile_pkey"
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
    "full_name": {
      "type": "text",
      "nullable": true
    },
    "city": {
      "type": "text",
      "nullable": true
    },
    "biography": {
      "type": "text",
      "nullable": true
    },
    "interests": {
      "type": "jsonb",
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
      "name": "personal_profile_city_check",
      "expression": "length(city) >= 1"
    },
    {
      "name": "personal_profile_interests_array",
      "expression": "jsonb_typeof(interests) = 'array'"
    },
    {
      "name": "personal_profile_schema_version_check",
      "expression": "schema_version >= 1"
    },
    {
      "name": "personal_profile_version_check",
      "expression": "version >= 1"
    },
    {
      "name": "personal_profile_timestamps",
      "expression": "updated_at >= created_at"
    },
    {
      "name": "personal_profile_full_name_check",
      "expression": "full_name IS NULL OR length(btrim(full_name)) > 0"
    }
  ],
  "uniques": [
    {
      "name": "personal_profile_account_key",
      "columns": [
        "account_uuid"
      ]
    },
    {
      "name": "personal_profile_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ]
};

export const PersonalProfileEntity = new EntitySchema<PersonalProfile>(options);
export default PersonalProfileEntity;
