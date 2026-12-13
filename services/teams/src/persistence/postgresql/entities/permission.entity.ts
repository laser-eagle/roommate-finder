import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Permission } from '../models/permission.js';

const options: EntitySchemaOptions<Permission> = {
  name: "Permission",
  tableName: "permission",
  schema: "teams",
  columns: {
    /** Stable permission code identifying a capability granted by a role. */
    permission_code: {"type": "text", "nullable": false, "primary": true, "primaryKeyConstraintName": "permission_pkey"},
    /** Human-readable explanation of this role or permission. */
    description: {"type": "text", "nullable": false},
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
 * Defines the staff capability catalog in `teams.permission`.
 * Each {@link Permission} has a stable code that team roles can include through role-permission records.
 */
export const PermissionEntity = new EntitySchema<Permission>(options);
export default PermissionEntity;
