import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { CompatibilityOption } from '../models/compatibility_option.js';

const options:EntitySchemaOptions<CompatibilityOption> = {
  "name": "CompatibilityOption",
  "tableName": "compatibility_option",
  "schema": "profiles",
  "columns": {
    "questionnaire_version": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "compatibility_option_pkey"
    },
    "question_code": {
      "type": "text",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "compatibility_option_pkey"
    },
    "option_code": {
      "type": "text",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "compatibility_option_pkey"
    },
    "label": {
      "type": "text",
      "nullable": false
    },
    "position": {
      "type": "integer",
      "nullable": false
    }
  },
  "checks": [
    {
      "name": "compatibility_option_questionnaire_version_positive",
      "expression": "questionnaire_version >= 1"
    },
    {
      "name": "compatibility_option_question_code_nonblank",
      "expression": "length(btrim(question_code)) > 0"
    },
    {
      "name": "compatibility_option_option_code_nonblank",
      "expression": "length(btrim(option_code)) > 0"
    },
    {
      "name": "compatibility_option_label_nonblank",
      "expression": "length(btrim(label)) > 0"
    },
    {
      "name": "compatibility_option_position_positive",
      "expression": "position >= 0"
    }
  ],
  "foreignKeys": [
    {
      "name": "compatibility_option_question_fk",
      "target": "CompatibilityQuestion",
      "columnNames": [
        "questionnaire_version",
        "question_code"
      ],
      "referencedColumnNames": [
        "questionnaire_version",
        "question_code"
      ],
      "onDelete": "RESTRICT",
      "onUpdate": "NO ACTION"
    }
  ],
  "indices": [],
  "uniques": [
    {
      "name": "compatibility_option_position_key",
      "columns": [
        "questionnaire_version",
        "question_code",
        "position"
      ]
    }
  ]
};

export const CompatibilityOptionEntity = new EntitySchema<CompatibilityOption>(options);
export default CompatibilityOptionEntity;
