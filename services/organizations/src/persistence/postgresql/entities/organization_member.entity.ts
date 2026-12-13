import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { OrganizationMember } from '../models/organization_member.js';

const options: EntitySchemaOptions<OrganizationMember> = {
  name: "OrganizationMember",
  tableName: "organization_member",
  schema: "organizations",
  columns: {
    /** Stable identifier of this account’s membership in an organization. */
    membership_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "organization_member_pkey"},
    /** Organization to which this account membership belongs. */
    organization_id: {"type": "uuid", "nullable": false},
    /** External Accounts identifier of the organization member. */
    account_id: {"type": "uuid", "nullable": false},
    /** Current lifecycle state used to determine whether this record is active or usable. */
    status: {"type": "text", "nullable": false},
    /** Time the membership began. */
    joined_at: {"type": "timestamp with time zone", "nullable": false},
    /** Time the membership ended; null while it has no recorded end. */
    ended_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "organization_member_status_check", "expression": "(length(btrim(status)) > 0)"},
  ],
  uniques: [
    {"name": "organization_member_organization_id_account_id_key", "columns": ["organization_id", "account_id"]},
    {"name": "organization_member_membership_id_organization_id_key", "columns": ["membership_id", "organization_id"]},
  ],
  foreignKeys: [
    {"name": "organization_member_organization_id_fkey", "target": "Organization", "columnNames": ["organization_id"], "referencedColumnNames": ["organization_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "organization_member_organization_id_idx", "columns": ["organization_id"], "unique": false},
    {"name": "organization_member_account_id_idx", "columns": ["account_id"], "unique": false},
  ],
};

/**
 * Links accounts to organizations in `organizations.organization_member`.
 * One {@link OrganizationMember} row per organization-and-account pair records the current membership lifecycle.
 */
export const OrganizationMemberEntity = new EntitySchema<OrganizationMember>(options);
export default OrganizationMemberEntity;
