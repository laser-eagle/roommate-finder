import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ActivationChallenge } from '../models/activation_challenge.js';

const options:EntitySchemaOptions<ActivationChallenge> = {
  "name": "ActivationChallenge",
  "tableName": "activation_challenge",
  "schema": "accounts",
  "columns": {
    "id": {
      "type": "integer",
      "primary": true,
      "generated": "increment",
      "primaryKeyConstraintName": "activation_challenge_pkey"
    },
    "uuid": {
      "type": "uuid",
      "nullable": false,
      "generated": "uuid"
    },
    "registration_id": {
      "type": "integer",
      "nullable": false
    },
    "method": {
      "type": "text",
      "nullable": false
    },
    "token_hash": {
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
    "sent_at": {
      "type": "timestamp with time zone",
      "nullable": true
    },
    "consumed_at": {
      "type": "timestamp with time zone",
      "nullable": true
    }
  },
  "checks": [
    {
      "name": "activation_challenge_token_hash_check",
      "expression": "(length(btrim(token_hash)) > 0)"
    },
    {
      "name": "activation_challenge_failed_attempt_count_check",
      "expression": "(failed_attempt_count >= 0)"
    },
    {
      "name": "activation_challenge_check",
      "expression": "(expires_at > created_at)"
    }
  ],
  "uniques": [
    {
      "name": "activation_challenge_token_hash_key",
      "columns": [
        "token_hash"
      ]
    },
    {
      "name": "activation_challenge_uuid_key",
      "columns": [
        "uuid"
      ]
    }
  ],
  "foreignKeys": [
    {
      "name": "activation_challenge_registration_id_fkey",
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
  "indices": [
    {
      "name": "activation_challenge_registration_id_idx",
      "columns": [
        "registration_id"
      ],
      "unique": false
    }
  ]
};

export const ActivationChallengeEntity = new EntitySchema<ActivationChallenge>(options);
export default ActivationChallengeEntity;
