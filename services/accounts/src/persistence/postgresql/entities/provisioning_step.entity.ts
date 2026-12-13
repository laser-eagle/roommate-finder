import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ProvisioningStep } from '../models/provisioning_step.js';

const options:EntitySchemaOptions<ProvisioningStep> = {
  "name": "ProvisioningStep",
  "tableName": "provisioning_step",
  "schema": "accounts",
  "columns": {
    "registration_id": {
      "type": "integer",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "provisioning_step_pkey"
    },
    "step_name": {
      "type": "text",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "provisioning_step_pkey"
    },
    "operation_key": {
      "type": "text",
      "nullable": false
    },
    "status": {
      "type": "text",
      "nullable": false
    },
    "account_id": {
      "type": "integer",
      "nullable": true
    },
    "attempt_count": {
      "type": "integer",
      "nullable": false
    },
    "error_code": {
      "type": "text",
      "nullable": true
    },
    "updated_at": {
      "type": "timestamp with time zone",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "provisioning_step_operation_key_check",
      "expression": "(length(btrim(operation_key)) > 0)"
    },
    {
      "name": "provisioning_step_status_check",
      "expression": "(length(btrim(status)) > 0)"
    },
    {
      "name": "provisioning_step_attempt_count_check",
      "expression": "(attempt_count >= 0)"
    }
  ],
  "uniques": [
    {
      "name": "provisioning_step_operation_key_key",
      "columns": [
        "operation_key"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "provisioning_step_registration_id_fkey",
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
    },
    {
      "name": "provisioning_step_account_fkey",
      "target": "Account",
      "columnNames": [
        "account_id"
      ],
      "referencedColumnNames": [
        "id"
      ],
      "onDelete": "NO ACTION"
    }
  ],
  "indices": [
    {
      "name": "provisioning_step_account_id_idx",
      "columns": [
        "account_id"
      ],
      "unique": false
    }
  ]
};

export const ProvisioningStepEntity = new EntitySchema<ProvisioningStep>(options);
export default ProvisioningStepEntity;
