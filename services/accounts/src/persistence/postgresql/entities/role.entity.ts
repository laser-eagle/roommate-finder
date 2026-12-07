import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Role } from '../models/role.js';

const options:EntitySchemaOptions<Role> = {
  "name": "Role",
  "tableName": "role",
  "schema": "accounts",
  "columns": {
    "role_code": {
      "type": "text",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "role_pkey"
    },
    "description": {
      "type": "text",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "role_role_code_check",
      "expression": "(role_code = ANY (ARRAY['renter'::text, 'roommate_seeker'::text, 'landlord'::text, 'property_manager'::text]))"
    }
  ],
  "uniques": [],
  "foreignKeys": [],
  "indices": []
};

export const RoleEntity = new EntitySchema<Role>(options);
export default RoleEntity;
