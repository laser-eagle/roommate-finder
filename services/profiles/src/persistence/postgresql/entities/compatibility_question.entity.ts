import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { CompatibilityQuestion } from '../models/compatibility_question.js';

const options:EntitySchemaOptions<CompatibilityQuestion> = {
  "name": "CompatibilityQuestion",
  "tableName": "compatibility_question",
  "schema": "profiles",
  "columns": {
    "questionnaire_version": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "compatibility_question_pkey"
    },
    "question_code": {
      "type": "text",
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "compatibility_question_pkey"
    },
    "prompt": {
      "type": "text",
      "nullable": false
    },
    "category": {
      "type": "text",
      "nullable": false
    },
    "position": {
      "type": "integer",
      "nullable": false
    },
    "is_required": {
      "type": "boolean",
      "nullable": false,
      "default": false
    }
  },
  "checks": [
    {
      "name": "compatibility_question_questionnaire_version_positive",
      "expression": "questionnaire_version >= 1"
    },
    {
      "name": "compatibility_question_question_code_nonblank",
      "expression": "length(btrim(question_code)) > 0"
    },
    {
      "name": "compatibility_question_prompt_nonblank",
      "expression": "length(btrim(prompt)) > 0"
    },
    {
      "name": "compatibility_question_category_nonblank",
      "expression": "length(btrim(category)) > 0"
    },
    {
      "name": "compatibility_question_position_positive",
      "expression": "position >= 0"
    }
  ],
  "foreignKeys": [
    {
      "name": "compatibility_question_edition_fk",
      "target": "CompatibilityQuestionnaire",
      "columnNames": [
        "questionnaire_version"
      ],
      "referencedColumnNames": [
        "questionnaire_version"
      ],
      "onDelete": "RESTRICT",
      "onUpdate": "NO ACTION"
    }
  ],
  "indices": [],
  "uniques": [
    {
      "name": "compatibility_question_position_key",
      "columns": [
        "questionnaire_version",
        "position"
      ]
    }
  ]
};

export const CompatibilityQuestionEntity = new EntitySchema<CompatibilityQuestion>(options);
export default CompatibilityQuestionEntity;
