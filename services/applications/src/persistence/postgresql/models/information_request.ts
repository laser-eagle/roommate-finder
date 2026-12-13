// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface InformationRequest {
  request_id: string;
  review_id: string;
  requested_from_account_id_ref: string;
  question: string;
  status: string;
  response_text: string | null;
  response_snapshot_id_ref: string | null;
  requested_at: Date;
  responded_at: Date | null;
  application_id: string;
}
export type NewInformationRequest = Omit<InformationRequest, 'response_text' | 'response_snapshot_id_ref' | 'responded_at'> & Partial<Pick<InformationRequest, 'response_text' | 'response_snapshot_id_ref' | 'responded_at'>>;
