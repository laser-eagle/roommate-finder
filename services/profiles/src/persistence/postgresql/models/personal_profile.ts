import type { UUID } from 'node:crypto';
import type { JsonValue } from '@roommate/persistence';

export interface PersonalProfile {
  id: number;
  uuid: UUID;
  account_uuid: UUID;
  full_name: string | null;
  city: string | null;
  biography: string | null;
  interests: JsonValue[];
  schema_version: string;
  version: string;
  created_at: Date;
  updated_at: Date;
}
export type NewPersonalProfile = Omit<PersonalProfile, 'id' | 'uuid' | 'full_name' | 'city' | 'biography' | 'created_at' | 'updated_at'> & Partial<Pick<PersonalProfile, 'id' | 'uuid' | 'full_name' | 'city' | 'biography' | 'created_at' | 'updated_at'>>;
