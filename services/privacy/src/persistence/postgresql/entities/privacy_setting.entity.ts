import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PrivacySetting } from '../models/privacy_setting.js';

const options: EntitySchemaOptions<PrivacySetting> = {
  name: "PrivacySetting",
  tableName: "privacy_setting",
  schema: "privacy",
  columns: {
    /** Stable identifier used to associate account settings and activity with a person. */
    account_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "privacy_setting_pkey"},
    /** Visibility policy used when displaying the account profile. */
    profile_visibility: {"type": "text", "nullable": false},
    /** Visibility policy used when exposing contact details. */
    contact_visibility: {"type": "text", "nullable": false},
    /** Policy used to decide who may initiate contact with this account. */
    message_policy: {"type": "text", "nullable": false},
    /** Time this record was last changed. */
    updated_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
  ],
};

/**
 * Stores one account's visibility and messaging policies in `privacy.privacy_setting`.
 * The account ID is both the primary key and the link to the owning account.
 */
export const PrivacySettingEntity = new EntitySchema<PrivacySetting>(options);
export default PrivacySettingEntity;
