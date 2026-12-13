import type { UUID } from 'node:crypto';

export interface Account {
  id: number;
  uuid: UUID;
  primary_email_id: number;
  status: string;
  created_at: Date;
  updated_at: Date;
  version: number;
}
export type NewAccount = Omit<Account, 'id' | 'uuid'> & Partial<Pick<Account, 'id' | 'uuid'>>;
