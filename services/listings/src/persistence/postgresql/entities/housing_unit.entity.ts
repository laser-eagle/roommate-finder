import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { HousingUnit } from '../models/housing_unit.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<HousingUnit> = {
  name: "HousingUnit",
  tableName: "housing_unit",
  schema: "listings",
  columns: {
    unit_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "housing_unit_pkey"},
    property_id: {"type": "uuid", "nullable": false},
    building_id: {"type": "uuid", "nullable": true},
    unit_label: {"type": "text", "nullable": false},
    occupancy_status: {"type": "text", "nullable": false},
    available_on: {"type": "date", "nullable": true},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "housing_unit_version_check", "expression": "(version >= 1)"},
    {"name": "housing_unit_occupancy_status_check", "expression": "(occupancy_status = ANY (ARRAY['occupied'::text, 'vacant'::text, 'notice_given'::text]))"},
  ],
  uniques: [
    {"name": "housing_unit_property_id_unit_label_key", "columns": ["property_id", "unit_label"]},
    {"name": "housing_unit_unit_id_property_id_key", "columns": ["unit_id", "property_id"]},
  ],
  foreignKeys: [
    {"name": "housing_unit_building_id_fkey", "target": "Building", "columnNames": ["building_id"], "referencedColumnNames": ["building_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "housing_unit_context_1", "target": "Building", "columnNames": ["building_id", "property_id"], "referencedColumnNames": ["building_id", "property_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "housing_unit_property_id_fkey", "target": "Property", "columnNames": ["property_id"], "referencedColumnNames": ["property_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "housing_unit_property_id_idx", "columns": ["property_id"], "unique": false},
    {"name": "housing_unit_building_id_idx", "columns": ["building_id"], "unique": false},
  ],
};

export const HousingUnitEntity = new EntitySchema<HousingUnit>(options);
export default HousingUnitEntity;
