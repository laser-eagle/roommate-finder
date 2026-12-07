import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

/**
 * Business presentation and contact information for one organization.
 * `organization_id_ref` links to the organization in Organizations' PostgreSQL store.
 * The document owns the public name, description, and contact details; Trust owns business verification records.
 */
export type BusinessProfile = {
  /** Stable document identifier used for lookup and updates. */
  _id: string;
  /** Organization identifier linking this business profile to its PostgreSQL organization. */
  organization_id_ref: string;
  /** Business name displayed to renters and other users. */
  public_name: string;
  /** Business description shown on the organization profile; omitted or null when unspecified. */
  description?: string | null;
  /** Business contact information used for public-facing communication. */
  contact_details: Record<string, JsonValue>;
  /** Document format version used to interpret stored fields. */
  schema_version: number | Long;
  /** Application-managed revision used to detect stale updates. */
  version: number | Long;
};
