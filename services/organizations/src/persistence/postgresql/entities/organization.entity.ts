import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Organization } from '../models/organization.js';

const options: EntitySchemaOptions<Organization> = {
  name: "Organization",
  tableName: "organization",
  schema: "organizations",
  columns: {
    /** Stable organization identifier. */
    organization_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "organization_pkey"},
    /** External Accounts identifier of the person who created the organization. */
    created_by_account_id: {"type": "uuid", "nullable": false},
    /** Organization name displayed to members and other users. */
    name: {"type": "text", "nullable": false},
    /** Current lifecycle state used to determine whether this record is active or usable. */
    status: {"type": "text", "nullable": false},
    /** Time this record was first created. */
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
    {"name": "organization_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "organization_created_by_account_id_idx", "columns": ["created_by_account_id"], "unique": false},
  ],
};

/**
 * Stores organizations and their creating accounts in `organizations.organization`.
 * Each {@link Organization} anchors its membership records.
 */
export const OrganizationEntity = new EntitySchema<Organization>(options);
export default OrganizationEntity;
