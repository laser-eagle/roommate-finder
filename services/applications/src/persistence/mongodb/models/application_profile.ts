// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type ApplicationProfile = {
  _id: string;
  account_id_ref: string;
  personal_information: Record<string, JsonValue>;
  income: Record<string, JsonValue>;
  rental_history: (Record<string, JsonValue> | (JsonValue)[] | string | boolean | number | Long | Decimal128 | null)[];
  references: (Record<string, JsonValue> | (JsonValue)[] | string | boolean | number | Long | Decimal128 | null)[];
  schema_version: number | Long;
  version: number | Long;
  documents: ({
    item_id: string;
    file_version_id_ref: string;
    document_kind: string;
  })[];
};
