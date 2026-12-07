import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ProfileEducation } from '../models/profile_education.js';

const options:EntitySchemaOptions<ProfileEducation> = {
  "name": "ProfileEducation",
  "tableName": "profile_education",
  "schema": "profiles",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "profile_education_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "personal_profile_id": {
      "type": "integer",
      "nullable": false
    },
    "institution_name": {
      "type": "text",
      "nullable": false
    },
    "qualification": {
      "type": "text",
      "nullable": true
    },
    "field_of_study": {
      "type": "text",
      "nullable": true
    },
    "started_on": {
      "type": "date",
      "nullable": true
    },
    "ended_on": {
      "type": "date",
      "nullable": true
    },
    "is_current": {
      "type": "boolean",
      "nullable": false,
      "default": false
    },
    "description": {
      "type": "text",
      "nullable": true
    },
    "version": {
      "type": "integer",
      "nullable": false,
      "default": 1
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
      "name": "profile_education_institution_name_nonblank",
      "expression": "length(btrim(institution_name)) > 0"
    },
    {
      "name": "profile_education_qualification_nonblank",
      "expression": "length(btrim(qualification)) > 0"
    },
    {
      "name": "profile_education_field_of_study_nonblank",
      "expression": "length(btrim(field_of_study)) > 0"
    },
    {
      "name": "profile_education_description_nonblank",
      "expression": "length(btrim(description)) > 0"
    },
    {
      "name": "profile_education_version_positive",
      "expression": "version >= 1"
    },
    {
      "name": "profile_education_timestamps",
      "expression": "updated_at >= created_at"
    },
    {
      "name": "profile_education_date_order",
      "expression": "ended_on >= started_on"
    },
    {
      "name": "profile_education_current_end",
      "expression": "NOT is_current OR ended_on IS NULL"
    }
  ],
  "foreignKeys": [
    {
      "name": "profile_education_profile_fk",
      "target": "PersonalProfile",
      "columnNames": [
        "personal_profile_id"
      ],
      "referencedColumnNames": [
        "id"
      ],
      "onDelete": "RESTRICT",
      "onUpdate": "NO ACTION"
    }
  ],
  "indices": [
    {
      "name": "profile_education_profile_idx",
      "columns": [
        "personal_profile_id"
      ]
    }
  ],
  "uniques": [
    {
      "name": "profile_education_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ]
};

export const ProfileEducationEntity = new EntitySchema<ProfileEducation>(options);
export default ProfileEducationEntity;
