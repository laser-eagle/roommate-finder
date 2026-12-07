import type { UUID } from 'node:crypto';

export interface ProfileReference {
  id: number;
  uuid: UUID;
  author_account_uuid: UUID;
  subject_account_uuid: UUID;
  relationship_type: string;
  body: string;
  moderation_status: string;
  created_at: Date;
}
export type NewProfileReference = Omit<ProfileReference, 'id' | 'uuid'> & Partial<Pick<ProfileReference, 'id' | 'uuid'>>;
