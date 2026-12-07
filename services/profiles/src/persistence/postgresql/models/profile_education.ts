import type { UUID } from 'node:crypto';

export interface ProfileEducation {
  id: number;
  uuid: UUID;
  personal_profile_id: number;
  institution_name: string;
  qualification: string | null;
  field_of_study: string | null;
  started_on: string | null;
  ended_on: string | null;
  is_current: boolean;
  description: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}
export type NewProfileEducation = Omit<ProfileEducation, 'id' | 'uuid' | 'qualification' | 'field_of_study' | 'started_on' | 'ended_on' | 'is_current' | 'description' | 'version' | 'created_at' | 'updated_at'> & Partial<Pick<ProfileEducation, 'id' | 'uuid' | 'qualification' | 'field_of_study' | 'started_on' | 'ended_on' | 'is_current' | 'description' | 'version' | 'created_at' | 'updated_at'>>;
