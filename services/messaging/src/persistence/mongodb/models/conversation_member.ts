// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type ConversationMember = {
  _id: string;
  conversation_id_ref: string;
  account_id_ref: string;
  role: string;
  joined_at: Date;
  left_at?: Date | null;
  last_read_message_id_ref?: string | null;
  schema_version: number | Long;
};
