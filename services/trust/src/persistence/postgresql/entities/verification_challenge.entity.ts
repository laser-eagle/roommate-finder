import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { VerificationChallenge } from '../models/verification_challenge.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<VerificationChallenge> = {
  name: "VerificationChallenge",
  tableName: "verification_challenge",
  schema: "trust",
  columns: {
    challenge_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "verification_challenge_pkey"},
    verification_id: {"type": "uuid", "nullable": false},
    method: {"type": "text", "nullable": false},
    token_hash: {"type": "text", "nullable": false},
    failed_attempt_count: {"type": "integer", "nullable": false},
    expires_at: {"type": "timestamp with time zone", "nullable": false},
    consumed_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "verification_challenge_token_hash_check", "expression": "(length(btrim(token_hash)) > 0)"},
    {"name": "verification_challenge_failed_attempt_count_check", "expression": "(failed_attempt_count >= 0)"},
  ],
  uniques: [
    {"name": "verification_challenge_token_hash_key", "columns": ["token_hash"]},
  ],
  foreignKeys: [
    {"name": "verification_challenge_verification_id_fkey", "target": "VerificationCase", "columnNames": ["verification_id"], "referencedColumnNames": ["verification_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "verification_challenge_verification_id_idx", "columns": ["verification_id"], "unique": false},
  ],
};

export const VerificationChallengeEntity = new EntitySchema<VerificationChallenge>(options);
export default VerificationChallengeEntity;
