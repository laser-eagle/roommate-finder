import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { AuthPrincipal } from '../models/auth_principal.js';

const options:EntitySchemaOptions<AuthPrincipal> = {
  "name": "AuthPrincipal",
  "tableName": "auth_principal",
  "schema": "auth",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "auth_principal_pkey"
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
    "provisioning_status": {
      "type": "text",
      "nullable": false
    },
    "failed_login_count": {
      "type": "integer",
      "nullable": false
    },
    "locked_until": {
      "type": "timestamp with time zone",
      "nullable": true
    },
    "created_at": {
      "type": "timestamp with time zone",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "auth_principal_failed_login_count_check",
      "expression": "(failed_login_count >= 0)"
    },
    {
      "name": "auth_principal_provisioning_status_check",
      "expression": "(provisioning_status = ANY (ARRAY['pending'::text, 'ready'::text]))"
    }
  ],
  "uniques": [
    {
      "name": "auth_principal_uuid_key",
      "columns": [
        "uuid"
      ]
    },
    {
      "name": "auth_principal_account_uuid_key",
      "columns": [
        "account_uuid"
      ]
    }
  ],
  "foreignKeys": [],
  "indices": []
};

export const AuthPrincipalEntity = new EntitySchema<AuthPrincipal>(options);
export default AuthPrincipalEntity;
