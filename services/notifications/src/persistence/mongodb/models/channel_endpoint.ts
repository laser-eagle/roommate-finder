// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type ChannelEndpoint = {
  _id: string;
  account_id_ref?: string | null;
  recipient_key: string;
  channel: string;
  address_ciphertext: string;
  status: string;
  verified_at?: Date | null;
  schema_version: number | Long;
};
