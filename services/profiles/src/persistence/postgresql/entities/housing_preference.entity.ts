import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { HousingPreference } from '../models/housing_preference.js';

const options:EntitySchemaOptions<HousingPreference> = {
  "name": "HousingPreference",
  "tableName": "housing_preference",
  "schema": "profiles",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "housing_preference_pkey"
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
    "budget_min_minor": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": true
    },
    "budget_max_minor": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": true
    },
    "currency": {
      "type": "text",
      "nullable": false
    },
    "preferred_locations": {
      "type": "jsonb",
      "nullable": false
    },
    "room_types": {
      "type": "jsonb",
      "nullable": false
    },
    "essential_amenities": {
      "type": "jsonb",
      "nullable": false
    },
    "lease_months_min": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": true
    },
    "lease_months_max": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": true
    },
    "move_in_date": {
      "type": "date",
      "nullable": true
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
      "name": "housing_preference_budget_min_minor_check",
      "expression": "budget_min_minor >= 0"
    },
    {
      "name": "housing_preference_budget_max_minor_check",
      "expression": "budget_max_minor >= 0"
    },
    {
      "name": "housing_preference_preferred_locations_array",
      "expression": "jsonb_typeof(preferred_locations) = 'array'"
    },
    {
      "name": "housing_preference_room_types_array",
      "expression": "jsonb_typeof(room_types) = 'array'"
    },
    {
      "name": "housing_preference_essential_amenities_array",
      "expression": "jsonb_typeof(essential_amenities) = 'array'"
    },
    {
      "name": "housing_preference_lease_months_min_check",
      "expression": "lease_months_min >= 0"
    },
    {
      "name": "housing_preference_lease_months_max_check",
      "expression": "lease_months_max >= 0"
    },
    {
      "name": "housing_preference_schema_version_check",
      "expression": "schema_version >= 1"
    },
    {
      "name": "housing_preference_version_check",
      "expression": "version >= 1"
    },
    {
      "name": "housing_budget_order",
      "expression": "budget_min_minor <= budget_max_minor"
    },
    {
      "name": "housing_lease_order",
      "expression": "lease_months_min <= lease_months_max"
    },
    {
      "name": "housing_currency",
      "expression": "currency ~ '^[A-Z]{3}$'"
    },
    {
      "name": "housing_preference_timestamps",
      "expression": "updated_at >= created_at"
    }
  ],
  "uniques": [
    {
      "name": "housing_preference_account_key",
      "columns": [
        "account_uuid"
      ]
    },
    {
      "name": "housing_preference_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ]
};

export const HousingPreferenceEntity = new EntitySchema<HousingPreference>(options);
export default HousingPreferenceEntity;
