import { EntitySchema, type EntitySchemaOptions } from 'typeorm';
import type { PropertyPortfolio } from '../models/property_portfolio.js';

// TypeORM EntitySchema options. Only this service owns these records.
const options: EntitySchemaOptions<PropertyPortfolio> = {
  name: "PropertyPortfolio",
  tableName: "property_portfolio",
  schema: "listings",
  columns: {
    portfolio_id: {"type": "uuid", "nullable": false, "primary": true, "primaryKeyConstraintName": "property_portfolio_pkey"},
    organization_id_ref: {"type": "uuid", "nullable": false},
    name: {"type": "text", "nullable": false},
  },
  checks: [
  ],
  uniques: [
    {"name": "property_portfolio_portfolio_id_organization_id_ref_key", "columns": ["portfolio_id", "organization_id_ref"]},
  ],
  foreignKeys: [
  ],
  indices: [
    {"name": "property_portfolio_organization_id_ref_idx", "columns": ["organization_id_ref"], "unique": false},
  ],
};

export const PropertyPortfolioEntity = new EntitySchema<PropertyPortfolio>(options);
export default PropertyPortfolioEntity;
