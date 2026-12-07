
/**
 * The profile visibility, contact visibility, and message policy selected by one account.
 * Consumers must apply these rules with current blocks; Notifications owns notification preferences.
 */
export interface PrivacySetting {
  /** Stable identifier used to associate account settings and activity with a person. */
  account_id: string;
  /** Visibility policy used when displaying the account profile. */
  profile_visibility: string;
  /** Visibility policy used when exposing contact details. */
  contact_visibility: string;
  /** Policy used to decide who may initiate contact with this account. */
  message_policy: string;
  /** Time this record was last changed. */
  updated_at: Date;
}
/**
 * Insert values for an account's {@link PrivacySetting}, including its visibility and message policies.
 */
export type NewPrivacySetting = PrivacySetting;
