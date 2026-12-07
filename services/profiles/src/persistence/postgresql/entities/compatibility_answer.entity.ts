import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { CompatibilityAnswer } from '../models/compatibility_answer.js';

const options:EntitySchemaOptions<CompatibilityAnswer> = {
  "name": "CompatibilityAnswer",
  "tableName": "compatibility_answer",
  "schema": "profiles",
  "columns": {
    "compatibility_profile_id": {
      "type": "integer",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "compatibility_answer_pkey"
    },
    "questionnaire_version": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": false
    },
    "question_code": {
      "type": "text",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "compatibility_answer_pkey"
    },
    "option_code": {
      "type": "text",
      "nullable": false
    },
    "version": {
      "type": "integer",
      "nullable": false,
      "default": 1
    },
    "created_at": {
      "type": "timestamp with time zone",
      "nullable": false,
      "default": () => 'CURRENT_TIMESTAMP'
    },
    "updated_at": {
      "type": "timestamp with time zone",
      "nullable": false,
      "default": () => 'CURRENT_TIMESTAMP'
    }
  },
  "checks": [
    {
      "name": "compatibility_answer_questionnaire_version_positive",
      "expression": "questionnaire_version >= 1"
    },
    {
      "name": "compatibility_answer_question_code_nonblank",
      "expression": "length(btrim(question_code)) > 0"
    },
    {
      "name": "compatibility_answer_option_code_nonblank",
      "expression": "length(btrim(option_code)) > 0"
    },
    {
      "name": "compatibility_answer_version_positive",
      "expression": "version >= 1"
    },
    {
      "name": "compatibility_answer_timestamps",
      "expression": "updated_at >= created_at"
    }
  ],
  "foreignKeys": [
    {
      "name": "compatibility_answer_profile_fk",
      "target": "CompatibilityProfile",
      "columnNames": [
        "compatibility_profile_id",
        "questionnaire_version"
      ],
      "referencedColumnNames": [
        "id",
        "questionnaire_version"
      ],
      "onDelete": "RESTRICT",
      "onUpdate": "NO ACTION"
    },
    {
      "name": "compatibility_answer_option_fk",
      "target": "CompatibilityOption",
      "columnNames": [
        "questionnaire_version",
        "question_code",
        "option_code"
      ],
      "referencedColumnNames": [
        "questionnaire_version",
        "question_code",
        "option_code"
      ],
      "onDelete": "RESTRICT",
      "onUpdate": "NO ACTION"
    }
  ],
  "indices": [
    {
      "name": "compatibility_answer_option_idx",
      "columns": [
        "questionnaire_version",
        "question_code",
        "option_code"
      ]
    }
  ],
  "uniques": []
};

export const CompatibilityAnswerEntity = new EntitySchema<CompatibilityAnswer>(options);
export default CompatibilityAnswerEntity;
