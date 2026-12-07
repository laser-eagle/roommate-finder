import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Account } from '../models/account.js';

const options:EntitySchemaOptions<Account> = {
  "name": "Account",
  "tableName": "account",
  "schema": "accounts",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "account_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "primary_email_id": {
      "type": "integer",
      "nullable": false
    },
    "status": {
      "type": "text",
      "nullable": false
    },
    "created_at": {
      "type": "timestamp with time zone",
      "nullable": false
    },
    "updated_at": {
      "type": "timestamp with time zone",
      "nullable": false
    },
    "version": {
      "type": "integer",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "account_status_check",
      "expression": "(length(btrim(status)) > 0)"
    },
    {
      "name": "account_version_check",
      "expression": "(version >= 1)"
    },
    {
      "name": "account_status_check1",
      "expression": "(status = ANY (ARRAY['pending'::text, 'active'::text, 'suspended'::text, 'deleted'::text]))"
    }
  ],
  "uniques": [
    {
      "name": "account_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "account_primary_email_fkey",
      "target": "AccountEmail",
      "columnNames": [
        "id",
        "primary_email_id"
      ],
      "referencedColumnNames": [
        "account_id",
        "id"
      ],
      "onDelete": "NO ACTION",
      "onUpdate": "NO ACTION",
      "deferrable": "INITIALLY DEFERRED"
    }
  ],
  "indices": []
};

export const AccountEntity = new EntitySchema<Account>(options);
export default AccountEntity;
