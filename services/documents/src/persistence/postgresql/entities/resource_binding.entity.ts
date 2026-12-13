import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { ResourceBinding } from '../models/resource_binding.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<ResourceBinding> = {
  name: "ResourceBinding",
  tableName: "resource_binding",
  schema: "documents",
  columns: {
    binding_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "resource_binding_pkey"},
    file_version_id_ref: {"type": "uuid", "nullable": false},
    owner_service: {"type": "text", "nullable": false},
    resource_type: {"type": "text", "nullable": false},
    resource_id_ref: {"type": "uuid", "nullable": false},
    visibility: {"type": "text", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
    revoked_at: {"type": "timestamp with time zone", "nullable": true},
  },
  checks: [
    {"name": "resource_binding_visibility_check", "expression": "(visibility = ANY (ARRAY['private'::text, 'public'::text]))"},
  ],
  uniques: [
    {"name": "resource_binding_file_version_id_ref_owner_service_resource_key", "columns": ["file_version_id_ref", "owner_service", "resource_type", "resource_id_ref"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "resource_binding_file_version_id_ref_idx", "columns": ["file_version_id_ref"], "unique": false},
    {"name": "resource_binding_resource_id_ref_idx", "columns": ["resource_id_ref"], "unique": false},
  ],
};

export const ResourceBindingEntity = new EntitySchema<ResourceBinding>(options);
export default ResourceBindingEntity;
