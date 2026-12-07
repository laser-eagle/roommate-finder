import type { IndexDescription, Document } from 'mongodb';
export type Store = 'postgresql' | 'mongodb' | 'neo4j';
export type Environment = Readonly<Record<string, string | undefined>>;
export type Report = (name: string) => void;
export interface GraphNode { label: string; key: string; properties: Record<string, string> }
export interface GraphEdge { type: string; from: string; to: string; key: string }
export interface GraphContract {
  nodes: GraphNode[];
  relationships: GraphEdge[];
  relationshipProperties: Record<string, string>;
  rules: string[];
}
export interface CollectionDefinition {
  collection: string;
  validator: string;
  indexes: IndexDescription[];
  schema: Document;
}
export interface StoreConfig {
  namespace?: string;
  engine?: string;
  dataSource?: string;
  entities?: string;
  bootstrap?: string;
  afterInitialize?: string;
  database?: string;
  collections?: string;
  prefix?: string;
  definition?: string;
  contract?: string;
}
export interface Manifest {
  service: string;
  format: 'source' | 'compiled';
  stores: Partial<Record<Store, StoreConfig>>;
}
export interface SchemaPlan {
  service: string;
  store: Store;
  config: StoreConfig;
  directory: string;
  source: string;
  collections: CollectionDefinition[];
  contract: GraphContract;
}
export interface Owner { service: string; manifest: Manifest; plans: SchemaPlan[] }
