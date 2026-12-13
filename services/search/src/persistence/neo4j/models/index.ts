// Service-owned record types. Keep aligned with the local schema and validators.
export interface MatchProfileNode {
  personal_profile_id: string;
  account_id_ref: string;
  compatibility_profile_id_ref: string;
  profile_version: number;
  preferences_version: number;
  compatibility_version: number;
}

export interface CompatibleWithRelationship {
  evaluation_id: string;
  evaluation_key: string;
  seeker_profile_id_ref: string;
  candidate_profile_id_ref: string;
  evaluation_version: string;
  source_versions_json: string;
  required_criteria_met: boolean;
  score?: number;
  explanation_json: string;
  computed_at: Date;
  expires_at: Date;
}
