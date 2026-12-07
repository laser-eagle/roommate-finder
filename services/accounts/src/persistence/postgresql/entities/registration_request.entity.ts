import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { RegistrationRequest } from '../models/registration_request.js';

const options:EntitySchemaOptions<RegistrationRequest> = {
  "name": "RegistrationRequest",
  "tableName": "registration_request",
  "schema": "accounts",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "registration_request_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "idempotency_key": {
      "type": "text",
      "nullable": false
    },
    "normalized_email": {
      "type": "text",
      "nullable": false
    },
    "payload_hash": {
      "type": "text",
      "nullable": false
    },
    "email_uuid": {
      "type": "uuid",
      "nullable": false
    },
    "status": {
      "type": "text",
      "nullable": false
    },
    "account_uuid": {
      "type": "uuid",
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
    "completed_at": {
      "type": "timestamp with time zone",
      "nullable": true
    }
  },
  "checks": [
    {
      "name": "registration_request_idempotency_key_check",
      "expression": "(length(btrim(idempotency_key)) > 0)"
    },
    {
      "name": "registration_request_status_check",
      "expression": "(length(btrim(status)) > 0)"
    },
    {
      "name": "registration_request_status_check1",
      "expression": "(status = ANY (ARRAY['pending'::text, 'provisioning'::text, 'completed'::text, 'failed'::text, 'expired'::text, 'cancelled'::text]))"
    },
    {
      "name": "registration_request_check",
      "expression": "(expires_at > created_at)"
    }
  ],
  "uniques": [
    {
      "name": "registration_request_idempotency_key_key",
      "columns": [
        "idempotency_key"
      ]
    },
    {
      "name": "registration_request_account_uuid_key",
      "columns": [
        "account_uuid"
      ]
    },
    {
      "name": "registration_request_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "foreignKeys": [],
  "indices": [
    {
      "name": "registration_request_account_uuid_idx",
      "columns": [
        "account_uuid"
      ],
      "unique": false
    }
  ]
};

export const RegistrationRequestEntity = new EntitySchema<RegistrationRequest>(options);
export default RegistrationRequestEntity;
