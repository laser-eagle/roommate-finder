// Service-owned record types. Keep aligned with the local schema and validators.
export interface AccountNode {
  account_id: string;
  source_version: number;
}

export interface GroupNode {
  group_id: string;
  source_version: number;
}

export interface PropertyNode {
  property_id: string;
  source_version: number;
}

export interface SharedSearchNode {
  shared_search_id: string;
  source_version: number;
}

export interface ConnectedToRelationship {
  source_key: string;
  source_version: number;
  projected_at: Date;
}

export interface FollowsPropertyRelationship {
  source_key: string;
  source_version: number;
  projected_at: Date;
}

export interface MemberOfRelationship {
  source_key: string;
  source_version: number;
  projected_at: Date;
}

export interface ParticipatesInRelationship {
  source_key: string;
  source_version: number;
  projected_at: Date;
}
