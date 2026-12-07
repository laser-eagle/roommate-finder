import { z } from 'zod';
import type { EvaluationScope } from './policy-expression.js';

const endpoint = z.strictObject({
  kind: z.string().regex(/^[A-Z][A-Za-z0-9]*$/),
  id: z.string().regex(/^(actor\.uuid|target\.[a-z][a-z0-9_]*)$/),
});
/** A directed edge with named node kinds. Each endpoint reads its UUID from `actor.uuid` or a target attribute. */
export const relationshipSchema = z.strictObject({
  from: endpoint, type: z.string().regex(/^[a-z][a-z0-9_]*$/), to: endpoint,
});
type Relationship = z.infer<typeof relationshipSchema>;
/** Reads one directed edge by its source key, relationship type and destination key. Node keys use `Kind/uuid`. */
export type HasRelationship = (from: string, type: string, to: string) => Promise<boolean>;

function nodeKey(node: Relationship['from'], scope: EvaluationScope) {
  let id = scope.principal.actor;
  if (node.id !== 'actor.uuid') {
    const key = node.id.slice('target.'.length);
    const value = scope.attributes[key];
    if (!Object.hasOwn(scope.attributes, key) || typeof value !== 'string') return undefined;
    id = value;
  }
  return typeof id === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
    ? node.kind + '/' + id.toLowerCase() : undefined;
}

/**
 * Resolves the two endpoint UUIDs and reads the exact directed edge.
 * @returns `true` for an existing edge, `false` for an absent edge, or `undefined` for an invalid endpoint.
 * @throws An error if the rule needs a graph reader and none is available, or if the graph read fails.
 */
export async function matchesRelationship(rule: Relationship, scope: EvaluationScope, lookup?: HasRelationship) {
  const from = nodeKey(rule.from, scope);
  const to = nodeKey(rule.to, scope);
  if (!from || !to) return undefined;
  if (!lookup) throw new Error('A graph relationship reader is required.');
  return lookup(from, rule.type, to);
}
