import { readFileSync } from 'node:fs';

type Predicate = Record<string, string | null>;
export interface Mapping {
  kind: string;
  table?: string;
  database?: string;
  collection?: string;
  id: string;
  edgeOnly?: boolean;
  exclude?: Predicate;
  edge?: { type: string; inverse?: string; from: [string, string]; to: [string, string]; when?: Predicate };
}
export interface Link { type: string; from: string; to: string }
export interface Projection { present: boolean; node: boolean; link?: Link }
export const keyOf = (kind: string, id: string) => kind + '/' + id;
export const fields = (m: Mapping) => [...new Set([m.id, ...Object.keys(m.exclude || {}),
  ...(m.edge ? [m.edge.from[1], m.edge.to[1], ...Object.keys(m.edge.when || {})] : [])])];
const active: Record<string, Mapping[]> = JSON.parse(readFileSync(new URL('./mappings.json', import.meta.url), 'utf8'));
export const mappings: Mapping[] = Object.entries(active).flatMap(([owner, entries]) => {
  for (const m of entries) {
    if (m.table ? !m.table.startsWith(owner + '.') || !/^[a-z_]+\.[a-z_]+$/.test(m.table)
      : m.database !== 'roommate_' + owner || !/^[a-z_]+$/.test(m.collection || '')) throw Error('Invalid graph source ownership');
    if (!/^[A-Z][A-Za-z]+$/.test(m.kind) || fields(m).some(field => !/^[a-z_]+$/.test(field))) throw Error('Invalid graph mapping');
  }
  return entries;
});
export const byKind = new Map(mappings.map(m => [m.kind, m]));
export const resourceKinds = mappings.filter(m => !m.edgeOnly).map(m => m.kind);
export const edgeTypes = (m: Mapping) => m.edge ? [m.edge.type, ...(m.edge.inverse ? [m.edge.inverse] : [])] : [];
export const relationshipTypes = mappings.flatMap(edgeTypes);
if (relationshipTypes.some(type => !/^[A-Za-z][A-Za-z_]*$/.test(type)) || new Set(relationshipTypes).size !== relationshipTypes.length ||
    byKind.size !== mappings.length || mappings.some(m => m.edge && (
  !resourceKinds.includes(m.edge.from[0]) || !resourceKinds.includes(m.edge.to[0])))) throw Error('Invalid graph endpoints');

export function project(m: Mapping, row?: Record<string, unknown>): Projection {
  const matches = (rule: Predicate) => Object.entries(rule).every(([field, value]) => row?.[field] === value);
  if (!row || (m.exclude && matches(m.exclude))) return { present: false, node: false };
  const result: Projection = { present: true, node: !m.edgeOnly };
  const edge = m.edge;
  if (edge && (!edge.when || matches(edge.when))) {
    const from = row[edge.from[1]], to = row[edge.to[1]];
    if (typeof from === 'string' && typeof to === 'string')
      result.link = { type: edge.type, from: keyOf(edge.from[0], from), to: keyOf(edge.to[0], to) };
  }
  return result;
}
