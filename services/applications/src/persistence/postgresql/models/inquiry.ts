// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface Inquiry {
  inquiry_id: string;
  prospect_id: string;
  sender_account_id_ref: string;
  conversation_id_ref: string | null;
  subject: string;
  received_at: Date;
}
export type NewInquiry = Omit<Inquiry, 'conversation_id_ref'> & Partial<Pick<Inquiry, 'conversation_id_ref'>>;
