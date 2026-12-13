import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { RequestedRole } from '../models/requested_role.js';

const options:EntitySchemaOptions<RequestedRole> = {
  "name": "RequestedRole",
  "tableName": "requested_role",
  "schema": "accounts",
  "columns": {
    "registration_id": {
      "type": "integer",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "requested_role_pkey"
    },
    "role_code": {
      "type": "text",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "requested_role_pkey"
    }
  },
  "checks": [
    {
      "name": "requested_role_role_code_check",
      "expression": "(length(btrim(role_code)) > 0)"
    },
    {
      "name": "requested_role_role_code_check1",
      "expression": "(role_code = ANY (ARRAY['renter'::text, 'roommate_seeker'::text, 'landlord'::text, 'property_manager'::text]))"
    }
  ],
  "uniques": [],
  "foreignKeys": [
    {
      "name": "requested_role_registration_id_fkey",
      "target": "RegistrationRequest",
      "columnNames": [
        "registration_id"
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

export const RequestedRoleEntity = new EntitySchema<RequestedRole>(options);
export default RequestedRoleEntity;
