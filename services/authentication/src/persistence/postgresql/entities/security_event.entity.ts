import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { SecurityEvent } from '../models/security_event.js';

const options:EntitySchemaOptions<SecurityEvent> = {
  "name": "SecurityEvent",
  "tableName": "security_event",
  "schema": "auth",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "security_event_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "principal_id": {
      "type": "integer",
      "nullable": true
    },
    "session_id": {
      "type": "integer",
      "nullable": true
    },
    "event_type": {
      "type": "text",
      "nullable": false
    },
    "outcome": {
      "type": "text",
      "nullable": false
    },
    "request_id": {
      "type": "text",
      "nullable": false
    },
    "occurred_at": {
      "type": "timestamp with time zone",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "security_event_check",
      "expression": "((session_id IS NULL) OR (principal_id IS NOT NULL))"
    }
  ],
  "uniques": [
    {
      "name": "security_event_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "security_event_principal_id_fkey",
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
    },
    {
      "name": "security_event_context_0",
      "target": "AccountSession",
      "columnNames": [
        "session_id",
        "principal_id"
      ],
      "referencedColumnNames": [
        "id",
        "principal_id"
      ],
      "onDelete": "NO ACTION",
      "onUpdate": "NO ACTION",
      "deferrable": "INITIALLY IMMEDIATE"
    },
    {
      "name": "security_event_session_id_fkey",
      "target": "AccountSession",
      "columnNames": [
        "session_id"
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
      "name": "security_event_principal_id_idx",
      "columns": [
        "principal_id"
      ],
      "unique": false
    },
    {
      "name": "security_event_session_id_idx",
      "columns": [
        "session_id"
      ],
      "unique": false
    }
  ]
};

export const SecurityEventEntity = new EntitySchema<SecurityEvent>(options);
export default SecurityEventEntity;
