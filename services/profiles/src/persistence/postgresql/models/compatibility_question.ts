export interface CompatibilityQuestion {
  questionnaire_version: string;
  question_code: string;
  prompt: string;
  category: string;
  position: number;
  is_required: boolean;
}
export type NewCompatibilityQuestion = Omit<CompatibilityQuestion, 'is_required'> & Partial<Pick<CompatibilityQuestion, 'is_required'>>;
