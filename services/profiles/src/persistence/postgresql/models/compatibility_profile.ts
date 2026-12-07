import type { UUID } from 'node:crypto';

export interface CompatibilityProfile {
  id: number;
  uuid: UUID;
  account_uuid: UUID;
  questionnaire_version: string;
  schema_version: string;
  version: string;
  created_at: Date;
  updated_at: Date;
}
export type NewCompatibilityProfile = Omit<CompatibilityProfile, 'id' | 'uuid' | 'created_at' | 'updated_at'> & Partial<Pick<CompatibilityProfile, 'id' | 'uuid' | 'created_at' | 'updated_at'>>;
