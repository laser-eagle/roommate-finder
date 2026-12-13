export interface CompatibilityQuestionnaire {
  questionnaire_version: string;
  title: string;
  created_at: Date;
}
export type NewCompatibilityQuestionnaire = Omit<CompatibilityQuestionnaire, 'created_at'> & Partial<Pick<CompatibilityQuestionnaire, 'created_at'>>;
