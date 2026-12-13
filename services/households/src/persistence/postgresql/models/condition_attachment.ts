// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue } from '@roommate/persistence';

export interface ConditionAttachment {
  attachment_id: string;
  condition_id: string;
  file_version_id_ref: string;
}
export type NewConditionAttachment = ConditionAttachment;
