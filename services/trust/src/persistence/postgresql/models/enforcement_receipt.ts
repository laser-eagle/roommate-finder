// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface EnforcementReceipt {
  receipt_id: string;
  action_id: string;
  owner_service: string;
  status: string;
  applied_version: number;
  acknowledged_at: Date | null;
}
export type NewEnforcementReceipt = Omit<EnforcementReceipt, 'acknowledged_at'> & Partial<Pick<EnforcementReceipt, 'acknowledged_at'>>;
