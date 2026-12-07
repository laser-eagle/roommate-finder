import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { RecoveryRequest } from '../models/recovery_request.js';

const options:EntitySchemaOptions<RecoveryRequest> = {
  "name": "RecoveryRequest",
  "tableName": "recovery_request",
  "schema": "auth",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "recovery_request_pkey"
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
    "status": {
      "type": "text",
      "nullable": false
    },
    "failed_attempt_count": {
      "type": "integer",
      "nullable": false
    },
    "created_at": {
      "type": "timestamp with time zone",
      "nullable": false
    },
    "expires_at": {
      "type": "timestamp with time zone",
      "nullable": false
    },
    "consumed_at": {
      "type": "timestamp with time zone",
      "nullable": true
    }
  },
  "checks": [
    {
      "name": "recovery_request_token_hash_check",
      "expression": "(length(btrim(token_hash)) > 0)"
    },
    {
      "name": "recovery_request_status_check",
      "expression": "(length(btrim(status)) > 0)"
    },
    {
      "name": "recovery_request_failed_attempt_count_check",
      "expression": "(failed_attempt_count >= 0)"
    },
    {
      "name": "recovery_request_check",
      "expression": "(expires_at > created_at)"
    }
  ],
  "uniques": [
    {
      "name": "recovery_request_token_hash_key",
      "columns": [
        "token_hash"
      ]
    },
    {
      "name": "recovery_request_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "recovery_request_account_id_fkey",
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
      "name": "recovery_request_account_id_idx",
      "columns": [
        "principal_id"
      ],
      "unique": false
    }
  ]
};

export const RecoveryRequestEntity = new EntitySchema<RecoveryRequest>(options);
export default RecoveryRequestEntity;
