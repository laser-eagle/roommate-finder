export interface CompatibilityAnswer {
  compatibility_profile_id: number;
  questionnaire_version: string;
  question_code: string;
  option_code: string;
  version: number;
  created_at: Date;
  updated_at: Date;
}
export type NewCompatibilityAnswer = Omit<CompatibilityAnswer, 'version' | 'created_at' | 'updated_at'> & Partial<Pick<CompatibilityAnswer, 'version' | 'created_at' | 'updated_at'>>;
