import type { UUID } from 'node:crypto';

export interface SecurityEvent {
  id: number;
  uuid: UUID;
  principal_id: number | null;
  session_id: number | null;
  event_type: string;
  outcome: string;
  request_id: string;
  occurred_at: Date;
}
export type NewSecurityEvent = Omit<SecurityEvent, 'id' | 'uuid' | 'principal_id' | 'session_id'> & Partial<Pick<SecurityEvent, 'id' | 'uuid' | 'principal_id' | 'session_id'>>;
