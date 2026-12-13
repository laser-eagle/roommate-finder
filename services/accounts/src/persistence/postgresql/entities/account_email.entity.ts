import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { AccountEmail } from '../models/account_email.js';

const options:EntitySchemaOptions<AccountEmail> = {
  "name": "AccountEmail",
  "tableName": "account_email",
  "schema": "accounts",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "account_email_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "account_id": {
      "type": "integer"
    },
    "normalized_email": {
      "type": "text"
    },
    "added_at": {
      "type": "timestamptz"
    },
    "verified_at": {
      "type": "timestamptz",
      "nullable": true
    },
    "deleted_at": {
      "type": "timestamptz",
      "nullable": true
    }
  },
  "uniques": [
    {
      "name": "account_email_owner_key",
      "columns": [
        "account_id",
        "id"
      ]
    },
    {
      "name": "account_email_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "checks": [
    {
      "name": "account_email_normalized",
      "expression": "normalized_email = lower(btrim(normalized_email)) AND position('@' in normalized_email) > 1"
    },
    {
      "name": "account_email_deletion_time",
      "expression": "deleted_at >= added_at"
    }
  ],
  "indices": [
    {
      "name": "account_email_current_unique",
      "columns": [
        "normalized_email"
      ],
      "unique": true,
      "where": "deleted_at IS NULL"
    },
    {
      "name": "account_email_history_idx",
      "columns": [
        "normalized_email",
        "added_at"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "account_email_owner_fkey",
      "target": "Account",
      "columnNames": [
        "account_id"
      ],
      "referencedColumnNames": [
        "id"
      ],
      "onDelete": "NO ACTION",
      "onUpdate": "NO ACTION",
      "deferrable": "INITIALLY DEFERRED"
    }
  ]
};

export const AccountEmailEntity = new EntitySchema<AccountEmail>(options);
export default AccountEmailEntity;
