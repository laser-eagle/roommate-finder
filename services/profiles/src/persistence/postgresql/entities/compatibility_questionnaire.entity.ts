import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { CompatibilityQuestionnaire } from '../models/compatibility_questionnaire.js';

const options:EntitySchemaOptions<CompatibilityQuestionnaire> = {
  "name": "CompatibilityQuestionnaire",
  "tableName": "compatibility_questionnaire",
  "schema": "profiles",
  "columns": {
    "questionnaire_version": {
      "type": "bigint",
      "transformer": exactDecimal,
      "nullable": false,
      "primary": true,
      "primaryKeyConstraintName": "compatibility_questionnaire_pkey"
    },
    "title": {
      "type": "text",
      "nullable": false
    },
    "created_at": {
      "type": "timestamp with time zone",
      "nullable": false,
      "default": () => 'CURRENT_TIMESTAMP'
    }
  },
  "checks": [
    {
      "name": "compatibility_questionnaire_questionnaire_version_positive",
      "expression": "questionnaire_version >= 1"
    },
    {
      "name": "compatibility_questionnaire_title_nonblank",
      "expression": "length(btrim(title)) > 0"
    }
  ],
  "foreignKeys": [],
  "indices": [],
  "uniques": []
};

export const CompatibilityQuestionnaireEntity = new EntitySchema<CompatibilityQuestionnaire>(options);
export default CompatibilityQuestionnaireEntity;
