import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PropertyFollow } from '../models/property_follow.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<PropertyFollow> = {
  name: "PropertyFollow",
  tableName: "property_follow",
  schema: "community",
  columns: {
    follow_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "property_follow_pkey"},
    account_id_ref: {"type": "uuid", "nullable": false},
    property_id_ref: {"type": "uuid", "nullable": false},
    created_at: {"type": "timestamp with time zone", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "property_follow_account_id_ref_property_id_ref_key", "columns": ["account_id_ref", "property_id_ref"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "property_follow_account_id_ref_idx", "columns": ["account_id_ref"], "unique": false},
    {"name": "property_follow_property_id_ref_idx", "columns": ["property_id_ref"], "unique": false},
  ],
};

export const PropertyFollowEntity = new EntitySchema<PropertyFollow>(options);
export default PropertyFollowEntity;
