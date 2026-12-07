export interface AccountRole {
  account_id: number;
  role_code: string;
  status: string;
  assigned_at: Date;
}
export type NewAccountRole = AccountRole;
