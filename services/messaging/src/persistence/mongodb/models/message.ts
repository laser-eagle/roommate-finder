// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type Message = {
  _id: string;
  conversation_id_ref: string;
  sender_member_id_ref: string;
  client_message_key: string;
  body: string;
  status: string;
  sent_at: Date;
  edited_at?: Date | null;
  schema_version: number | Long;
  attachments: ({
    attachment_id: string;
    file_version_id_ref: string;
    display_name: string;
  })[];
};
