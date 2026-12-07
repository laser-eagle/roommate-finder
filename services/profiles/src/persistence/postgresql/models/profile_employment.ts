import type { UUID } from 'node:crypto';

export interface ProfileEmployment {
  id: number;
  uuid: UUID;
  personal_profile_id: number;
  organization_name: string;
  job_title: string;
  employment_type: 'permanent' | 'temporary' | 'contract' | 'self_employed' | 'internship' | 'volunteer' | 'other' | null;
  started_on: string | null;
  ended_on: string | null;
  is_current: boolean;
  description: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}
export type NewProfileEmployment = Omit<ProfileEmployment, 'id' | 'uuid' | 'employment_type' | 'started_on' | 'ended_on' | 'is_current' | 'description' | 'version' | 'created_at' | 'updated_at'> & Partial<Pick<ProfileEmployment, 'id' | 'uuid' | 'employment_type' | 'started_on' | 'ended_on' | 'is_current' | 'description' | 'version' | 'created_at' | 'updated_at'>>;
