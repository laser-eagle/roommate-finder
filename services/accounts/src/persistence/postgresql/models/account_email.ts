import type { UUID } from 'node:crypto';

export interface AccountEmail {
  id: number;
  uuid: UUID;
  account_id: number;
  normalized_email: string;
  added_at: Date;
  verified_at: Date | null;
  deleted_at: Date | null;
}
export type NewAccountEmail = Omit<AccountEmail, 'id' | 'uuid' | 'verified_at' | 'deleted_at'> & Partial<Pick<AccountEmail, 'id' | 'uuid' | 'verified_at' | 'deleted_at'>>;
