
/**
 * A directional block from one account to another, used to restrict messaging and matching.
 * Preserves which account initiated the block and when it was created.
 */
export interface AccountBlock {
  /** Account that initiated the block. */
  blocker_account_id: string;
  /** Account whose contact or visibility is restricted by the block. */
  blocked_account_id: string;
  /** Time this record was first created. */
  created_at: Date;
}
/**
 * Insert values for an {@link AccountBlock}, with distinct blocker and blocked account IDs.
 */
export type NewAccountBlock = AccountBlock;
