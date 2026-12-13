import type { GraphContract } from '../schema/types.js';
import { createHash } from 'node:crypto';
import neo4j from 'neo4j-driver';
import { fields, identifier, plain, uuid } from './values.js';
import { ownsRelationshipType } from '../schema/graph-ownership.js';

export function canonical(value:unknown):string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (plain(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

export function validateContract(contract:GraphContract, service:string) {
  const prefix = service[0].toUpperCase() + service.slice(1);
  const labels = new Set();
  for (const node of contract.nodes) {
    if (!identifier(node.label).startsWith(prefix) || labels.has(node.label)) throw new Error('Graph node ownership mismatch.');
    identifier(node.key); Object.keys(node.properties).forEach(identifier); labels.add(node.label);
  }
  const types = new Set();
  for (const edge of contract.relationships) {
    if (!ownsRelationshipType(service, identifier(edge.type)) || types.has(edge.type) || !labels.has(edge.from) || !labels.has(edge.to)) throw new Error('Graph relationship ownership mismatch.');
    identifier(edge.key); types.add(edge.type);
  }
  Object.keys(contract.relationshipProperties).forEach(identifier);
}

export function properties(value:Record<string, unknown>, definitions:Record<string, string>):Record<string, unknown> {
  fields(value, Object.keys(definitions), { empty:false });
  const result:Record<string, unknown> = {};
  for (const [name, description] of Object.entries(definitions)) {
    const item = value[name];
    if (description.startsWith('optional') && (item === undefined || item === null)) continue;
    if (description.startsWith('UUID string')) uuid(item);
    else if (description === 'positive integer') {
      if (!Number.isSafeInteger(item) || (item as number) < 1) throw new Error(`${name} requires a positive safe integer.`);
    } else if (description.includes('finite number')) {
      if (typeof item !== 'number' || !Number.isFinite(item)) throw new Error(`${name} requires a finite number.`);
    } else if (description === 'boolean') {
      if (typeof item !== 'boolean') throw new Error(`${name} requires a boolean.`);
    } else if (description === 'Neo4j datetime') {
      if (!(item instanceof Date) || !Number.isFinite(item.getTime())) throw new Error(`${name} requires a valid Date.`);
    } else if (typeof item !== 'string' || !item.trim()) throw new Error(`${name} requires a nonempty string.`);
    if (name.endsWith('_json')) {
      const parsed = JSON.parse(item as string);
      if (!plain(parsed)) throw new Error(`${name} requires an encoded JSON object.`);
      if (name === 'source_versions_json' && canonical(parsed) !== item) throw new Error('Source versions must use canonical JSON.');
    }
    result[name] = description === 'positive integer' ? neo4j.int(item as number)
      : description === 'Neo4j datetime' ? neo4j.types.DateTime.fromStandardDate(item as Date) : item;
  }
  return result;
}

export function validateEndpoints(type:string, from:string, to:string, value:Record<string, unknown>) {
  uuid(from); uuid(to);
  if (type === 'COMMUNITY_CONNECTED_TO' && from >= to) throw new Error('Connections require a distinct, canonical ordered account pair.');
  if (type === 'SEARCH_COMPATIBLE_WITH') {
    if (from === to || value.seeker_profile_id_ref !== from || value.candidate_profile_id_ref !== to) throw new Error('Search evaluation endpoints do not match.');
    if (!((value.expires_at as Date) > (value.computed_at as Date))) throw new Error('Search evaluation expiration must follow computation.');
    const input = [from, to, value.evaluation_version, JSON.parse(value.source_versions_json as string)];
    const expected = createHash('sha256').update(canonical(input)).digest('hex');
    if (value.evaluation_key !== expected) throw new Error('Search evaluation key does not match its source versions.');
  }
}

export function output(value:Record<string, unknown>):Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key,
    neo4j.isInt(item) ? item.toNumber() : neo4j.isDateTime(item) ? item.toStandardDate() : item,
  ]));
}

export function sameProjection(stored:Record<string, unknown>, proposed:Record<string, unknown>):boolean {
  const normalize = (value:Record<string, unknown>) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null && item !== undefined)
    .map(([name, item]) => [name, item instanceof Date ? item.toISOString() : item]));
  return canonical(normalize(stored)) === canonical(normalize(proposed));
}
