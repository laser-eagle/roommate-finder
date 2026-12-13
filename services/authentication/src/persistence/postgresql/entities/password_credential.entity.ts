import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PasswordCredential } from '../models/password_credential.js';

const options:EntitySchemaOptions<PasswordCredential> = {
  "name": "PasswordCredential",
  "tableName": "password_credential",
  "schema": "auth",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "password_credential_pkey"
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
    "registration_uuid": {
      "type": "uuid",
      "nullable": false
    },
    "password_hash": {
      "type": "text",
      "nullable": false
    },
    "changed_at": {
      "type": "timestamp with time zone",
      "nullable": false
    },
    "credential_version": {
      "type": "integer",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "password_credential_password_hash_check",
      "expression": "(length(btrim(password_hash)) > 0)"
    },
    {
      "name": "password_credential_credential_version_check",
      "expression": "(credential_version >= 1)"
    }
  ],
  "uniques": [
    {
      "name": "password_credential_registration_uuid_key",
      "columns": [
        "registration_uuid"
      ]
    },
    {
      "name": "password_credential_uuid_key",
      "columns": [
        "uuid"
      ]
    },
    {
      "name": "password_credential_principal_key",
      "columns": [
        "principal_id"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "password_credential_principal_id_fkey",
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
  "indices": []
};

export const PasswordCredentialEntity = new EntitySchema<PasswordCredential>(options);
export default PasswordCredentialEntity;
