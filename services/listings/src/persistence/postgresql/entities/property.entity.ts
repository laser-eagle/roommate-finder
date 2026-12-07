import { exactDecimal } from '@roommate/persistence';
import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { Property } from '../models/property.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<Property> = {
  name: "Property",
  tableName: "property",
  schema: "listings",
  columns: {
    property_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "property_pkey"},
    organization_id_ref: {"type": "uuid", "nullable": true},
    owner_account_id_ref: {"type": "uuid", "nullable": true},
    portfolio_id: {"type": "uuid", "nullable": true},
    address_line: {"type": "text", "nullable": false},
    city: {"type": "text", "nullable": false},
    region: {"type": "text", "nullable": false},
    postal_code: {"type": "text", "nullable": false},
    country_code: {"type": "text", "nullable": false},
    latitude: {"type": "numeric", transformer: exactDecimal, "nullable": true},
    longitude: {"type": "numeric", transformer: exactDecimal, "nullable": true},
    version: {"type": "integer", "nullable": false},
  },
  checks: [
    {"name": "property_version_check", "expression": "(version >= 1)"},
    {"name": "property_check", "expression": "((organization_id_ref IS NULL) <> (owner_account_id_ref IS NULL))"},
    {"name": "property_check1", "expression": "((portfolio_id IS NULL) OR (organization_id_ref IS NOT NULL))"},
    {"name": "property_check2", "expression": "((latitude IS NULL) = (longitude IS NULL))"},
    {"name": "property_latitude_check", "expression": "((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric))"},
    {"name": "property_longitude_check", "expression": "((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric))"},
  ],
  uniques: [
  ],
  foreignKeys: [
    {"name": "property_context_0", "target": "PropertyPortfolio", "columnNames": ["portfolio_id", "organization_id_ref"], "referencedColumnNames": ["portfolio_id", "organization_id_ref"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
    {"name": "property_portfolio_id_fkey", "target": "PropertyPortfolio", "columnNames": ["portfolio_id"], "referencedColumnNames": ["portfolio_id"], "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "deferrable": "INITIALLY IMMEDIATE"},
  ],
  indices: [
    {"name": "property_organization_id_ref_idx", "columns": ["organization_id_ref"], "unique": false},
    {"name": "property_owner_account_id_ref_idx", "columns": ["owner_account_id_ref"], "unique": false},
    {"name": "property_portfolio_id_idx", "columns": ["portfolio_id"], "unique": false},
  ],
};

export const PropertyEntity = new EntitySchema<Property>(options);
export default PropertyEntity;
