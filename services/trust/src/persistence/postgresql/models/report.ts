// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Report {
  report_id: string;
  case_id: string | null;
  reporter_account_id_ref: string;
  target_service: string;
  target_type: string;
  target_id_ref: string;
  reason: string;
  details: string;
  submitted_at: Date;
}
export type NewReport = Omit<Report, 'case_id'> & Partial<Pick<Report, 'case_id'>>;
