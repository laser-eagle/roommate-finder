export interface CompatibilityOption {
  questionnaire_version: string;
  question_code: string;
  option_code: string;
  label: string;
  position: number;
}
export type NewCompatibilityOption = CompatibilityOption;
