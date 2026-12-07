import { Long, Decimal128, Int32, Double } from 'mongodb';

export function identifier(value:string):string {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(value)) throw new Error('Invalid repository identifier.');
  return value;
}
export function plain(value:unknown):value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}
export interface FieldOptions { empty?:boolean; excluded?:readonly string[] }
export function fields(record:unknown, allowed:readonly string[], { empty = true, excluded = [] }:FieldOptions = {}):asserts record is Record<string, unknown> {
  if (!plain(record) || (!empty && !Object.keys(record).length)) throw new Error('Expected a nonempty record.');
  for (const [key, value] of Object.entries(record)) {
    if (!allowed.includes(key) || excluded.includes(key) || value === undefined) throw new Error(`Invalid repository field: ${key}.`);
  }
}
export function page(options:unknown = {}, allowed:readonly string[]):{ limit:number; offset:number; order:Record<string, 'ASC' | 'DESC'> } {
  fields(options, ['limit','offset','order']);
  const { limit = 50, offset = 0, order = {} } = options;
  if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('Repository limit must be between 1 and 100.');
  if (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 || offset > 10000) throw new Error('Repository offset must be between 0 and 10000.');
  fields(order, allowed);
  if (Object.values(order).some(value => value !== 'ASC' && value !== 'DESC')) throw new Error('Repository order must be ASC or DESC.');
  return { limit, offset, order:order as Record<string, 'ASC' | 'DESC'> };
}
export function data(value:unknown):void {
  if (value === null || ['string','boolean'].includes(typeof value)) return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (value instanceof Date && Number.isFinite(value.getTime())) return;
  if (Array.isArray(value)) { value.forEach(data); return; }
  if ([Long, Decimal128, Int32, Double].some(type => value instanceof type)) return;
  if (plain(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.') || ['__proto__','constructor','prototype'].includes(key)) throw new Error('Query operators and prototype keys are not repository data.');
      data(child);
    }
    return;
  }
  throw new Error('Unsupported repository data value.');
}
export function uuid(value:unknown):string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) throw new Error('Expected a UUID string.');
  return value;
}
export function activeScope(parent:() => void):{ assert:() => void; end:() => void } {
  let active = true;
  return { assert() { parent(); if (!active) throw new Error('The repository transaction has ended.'); }, end() { active = false; } };
}
