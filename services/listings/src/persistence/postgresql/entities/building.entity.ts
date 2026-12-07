import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Building } from '../models/building.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Building> = {
  name: "Building",
  tableName: "building",
  schema: "listings",
  columns: {
    building_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "building_pkey"},
    property_id: {"type": "uuid", "nullable": false},
    name: {"type": "text", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "building_building_id_property_id_key", "columns": ["building_id", "property_id"]},
  ],
  foreignKeys: [
    {"name": "building_property_id_fkey", "target": "Property", "columnNames": ["property_id"], "referencedColumnNames": ["property_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "building_property_id_idx", "columns": ["property_id"], "unique": false},
  ],
};

export const BuildingEntity = new EntitySchema<Building>(options);
export default BuildingEntity;
