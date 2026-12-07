import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { AccountBlock } from '../models/account_block.js';

const options: EntitySchemaOptions<AccountBlock> = {
  name: "AccountBlock",
  tableName: "account_block",
  schema: "privacy",
  columns: {
    /** Account that initiated the block. */
    blocker_account_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "account_block_pkey"},
    /** Account whose contact or visibility is restricted by the block. */
    blocked_account_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "account_block_pkey"},
    /** Time this record was first created. */
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "account_block_check", "expression": "(blocker_account_id <> blocked_account_id)"},
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
  ],
};

/**
 * Persists directional account blocks in `privacy.account_block`.
 * The composite key permits one block per ordered account pair, and a check rejects self-blocks.
 */
export const AccountBlockEntity = new EntitySchema<AccountBlock>(options);
export default AccountBlockEntity;
