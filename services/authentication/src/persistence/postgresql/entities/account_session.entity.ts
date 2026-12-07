import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { AccountSession } from '../models/account_session.js';

const options:EntitySchemaOptions<AccountSession> = {
  "name": "AccountSession",
  "tableName": "account_session",
  "schema": "auth",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "account_session_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "principal_id": {
      "type": "integer",
      "nullable": false
    },
    "token_hash": {
      "type": "text",
      "nullable": false
    },
    "credential_version": {
      "type": "integer",
      "nullable": false
    },
    "device_label": {
      "type": "text",
      "nullable": true
    },
    "created_at": {
      "type": "timestamp with time zone",
      "nullable": false
    },
    "last_seen_at": {
      "type": "timestamp with time zone",
      "nullable": false
    },
    "expires_at": {
      "type": "timestamp with time zone",
      "nullable": false
    },
    "revoked_at": {
      "type": "timestamp with time zone",
      "nullable": true
    }
  },
  "checks": [
    {
      "name": "account_session_token_hash_check",
      "expression": "(length(btrim(token_hash)) > 0)"
    },
    {
      "name": "account_session_credential_version_check",
      "expression": "(credential_version >= 1)"
    },
    {
      "name": "account_session_check",
      "expression": "(expires_at > created_at)"
    },
    {
      "name": "account_session_check1",
      "expression": "(last_seen_at >= created_at)"
    }
  ],
  "uniques": [
    {
      "name": "account_session_token_hash_key",
      "columns": [
        "token_hash"
      ]
    },
    {
      "name": "account_session_id_principal_id_key",
      "columns": [
        "id",
        "principal_id"
      ]
    },
    {
      "name": "account_session_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "account_session_principal_id_fkey",
      "target": "AuthPrincipal",
      "columnNames": [
        "principal_id"
      ],
      "referencedColumnNames": [
        "id"
      ],
      "onDelete": "NO ACTION",
      "onUpdate": "NO ACTION",
      "deferrable": "INITIALLY IMMEDIATE"
    }
  ],
  "indices": [
    {
      "name": "account_session_principal_id_idx",
      "columns": [
        "principal_id"
      ],
      "unique": false
    }
  ]
};

export const AccountSessionEntity = new EntitySchema<AccountSession>(options);
export default AccountSessionEntity;
