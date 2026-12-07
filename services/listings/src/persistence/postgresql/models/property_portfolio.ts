// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface PropertyPortfolio {
  portfolio_id: string;
  organization_id_ref: string;
  name: string;
}
export type NewPropertyPortfolio = PropertyPortfolio;
