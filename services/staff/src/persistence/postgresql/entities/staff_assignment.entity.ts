import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { StaffAssignment } from '../models/staff_assignment.js';

const options: EntitySchemaOptions<StaffAssignment> = {
  name: "StaffAssignment",
  tableName: "staff_assignment",
  schema: "staff",
  columns: {
    /** Stable identifier for a staff role and its access scope. */
    assignment_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "staff_assignment_pkey"},
    /** External Organizations membership identifier identifying the participating account. */
    membership_id: {"type": "uuid", "nullable": false},
    /** External Teams role identifier defining the assigned capabilities. */
    team_role_id: {"type": "uuid", "nullable": false},
    /** Access scope: organization for all organizational access, or property for one property. */
    scope_type: {"type": "text", "nullable": false},
    /** External Listings property identifier required for property scope; null for organization scope. */
    property_id_ref: {"type": "uuid", "nullable": true},
    /** External Organizations identifier defining the organization context. */
    organization_id: {"type": "uuid", "nullable": false},
  },
  checks: [
    {"name": "staff_assignment_check", "expression": "(((scope_type = 'organization'::text) AND (property_id_ref IS NULL)) OR ((scope_type = 'property'::text) AND (property_id_ref IS NOT NULL)))"},
  ],
  uniques: [
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "staff_assignment_membership_id_idx", "columns": ["membership_id"], "unique": false},
    {"name": "staff_assignment_team_role_id_idx", "columns": ["team_role_id"], "unique": false},
    {"name": "staff_assignment_property_id_ref_idx", "columns": ["property_id_ref"], "unique": false},
    {"name": "staff_assignment_scope", "columns": ["membership_id", "property_id_ref", "scope_type", "team_role_id"], "unique": true, "synchronize": false},
  ],
};

/**
 * Stores scoped staff-role assignments in `staff.staff_assignment`.
 * Callers must validate membership and role organization through Organizations and Teams; property scope requires a Listings property reference.
 */
export const StaffAssignmentEntity = new EntitySchema<StaffAssignment>(options);
export default StaffAssignmentEntity;
