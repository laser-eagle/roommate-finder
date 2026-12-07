import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { AccountRole } from '../models/account_role.js';

const options:EntitySchemaOptions<AccountRole> = {
  "name": "AccountRole",
  "tableName": "account_role",
  "schema": "accounts",
  "columns": {
    "account_id": {
      "type": "integer",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "account_role_pkey"
    },
    "role_code": {
      "type": "text",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "account_role_pkey"
    },
    "status": {
      "type": "text",
      "nullable": false
    },
    "assigned_at": {
      "type": "timestamp with time zone",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "account_role_role_code_check",
      "expression": "(length(btrim(role_code)) > 0)"
    },
    {
      "name": "account_role_status_check",
      "expression": "(length(btrim(status)) > 0)"
    }
  ],
  "uniques": [],
  "foreignKeys": [
    {
      "name": "account_role_account_id_fkey",
      "target": "Account",
      "columnNames": [
        "account_id"
      ],
      "referencedColumnNames": [
        "id"
      ],
      "onDelete": "NO ACTION",
      "onUpdate": "NO ACTION",
      "deferrable": "INITIALLY IMMEDIATE"
    },
    {
      "name": "account_role_role_code_fkey",
      "target": "Role",
      "columnNames": [
        "role_code"
      ],
      "referencedColumnNames": [
        "role_code"
      ],
      "onDelete": "NO ACTION",
      "onUpdate": "NO ACTION",
      "deferrable": "INITIALLY IMMEDIATE"
    }
  ],
  "indices": []
};

export const AccountRoleEntity = new EntitySchema<AccountRole>(options);
export default AccountRoleEntity;
