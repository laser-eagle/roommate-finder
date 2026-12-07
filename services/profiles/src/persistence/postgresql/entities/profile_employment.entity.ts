import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ProfileEmployment } from '../models/profile_employment.js';

const options:EntitySchemaOptions<ProfileEmployment> = {
  "name": "ProfileEmployment",
  "tableName": "profile_employment",
  "schema": "profiles",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "profile_employment_pkey"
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
    "organization_name": {
      "type": "text",
      "nullable": false
    },
    "job_title": {
      "type": "text",
      "nullable": false
    },
    "employment_type": {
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
      "name": "profile_employment_organization_name_nonblank",
      "expression": "length(btrim(organization_name)) > 0"
    },
    {
      "name": "profile_employment_job_title_nonblank",
      "expression": "length(btrim(job_title)) > 0"
    },
    {
      "name": "profile_employment_employment_type_nonblank",
      "expression": "length(btrim(employment_type)) > 0"
    },
    {
      "name": "profile_employment_description_nonblank",
      "expression": "length(btrim(description)) > 0"
    },
    {
      "name": "profile_employment_version_positive",
      "expression": "version >= 1"
    },
    {
      "name": "profile_employment_timestamps",
      "expression": "updated_at >= created_at"
    },
    {
      "name": "profile_employment_date_order",
      "expression": "ended_on >= started_on"
    },
    {
      "name": "profile_employment_current_end",
      "expression": "NOT is_current OR ended_on IS NULL"
    },
    {
      "name": "profile_employment_type",
      "expression": "employment_type IN ('permanent','temporary','contract','self_employed','internship','volunteer','other')"
    }
  ],
  "foreignKeys": [
    {
      "name": "profile_employment_profile_fk",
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
      "name": "profile_employment_profile_idx",
      "columns": [
        "personal_profile_id"
      ]
    }
  ],
  "uniques": [
    {
      "name": "profile_employment_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ]
};

export const ProfileEmploymentEntity = new EntitySchema<ProfileEmployment>(options);
export default ProfileEmploymentEntity;
