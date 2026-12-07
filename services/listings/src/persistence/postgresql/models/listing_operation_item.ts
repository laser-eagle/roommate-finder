// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ListingOperationItem {
  item_id: string;
  operation_id: string;
  listing_id_ref: string | null;
  item_number: number;
  expected_listing_version: number | null;
  status: string;
  error_code: string | null;
  completed_at: Date | null;
}
export type NewListingOperationItem = Omit<ListingOperationItem, 'listing_id_ref' | 'expected_listing_version' | 'error_code' | 'completed_at'> & Partial<Pick<ListingOperationItem, 'listing_id_ref' | 'expected_listing_version' | 'error_code' | 'completed_at'>>;
