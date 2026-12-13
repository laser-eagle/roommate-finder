import type { CollectionDefinition, SchemaPlan } from './types.js';
export function currentCollections(plan: SchemaPlan): CollectionDefinition[] {
  return plan.collections;
}
