export interface ProvisioningStep {
  registration_id: number;
  step_name: string;
  operation_key: string;
  status: string;
  account_id: number | null;
  attempt_count: number;
  error_code: string | null;
  updated_at: Date;
}
export type NewProvisioningStep = Omit<ProvisioningStep, 'account_id' | 'error_code'> & Partial<Pick<ProvisioningStep, 'account_id' | 'error_code'>>;
