// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Property {
  property_id: string;
  organization_id_ref: string | null;
  owner_account_id_ref: string | null;
  portfolio_id: string | null;
  address_line: string;
  city: string;
  region: string;
  postal_code: string;
  country_code: string;
  latitude: string | null;
  longitude: string | null;
  version: number;
}
export type NewProperty = Omit<Property, 'organization_id_ref' | 'owner_account_id_ref' | 'portfolio_id' | 'latitude' | 'longitude'> & Partial<Pick<Property, 'organization_id_ref' | 'owner_account_id_ref' | 'portfolio_id' | 'latitude' | 'longitude'>>;
