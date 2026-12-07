import type { UUID } from 'node:crypto';
/** Plain HTTP is permitted only for local prototype processes. */
export function internalUrl(value:string|undefined, name:string):string {
  if (!value) throw new Error(`${name} is required.`);
  const url=new URL(value);
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if ((url.protocol!=='https:' && !(url.protocol==='http:' && local)) || url.username || url.password || url.search || url.hash || url.pathname!=='/') {
    throw new Error(`${name} must be an HTTPS origin or a loopback HTTP origin.`);
  }
  return url.origin;
}

/** Validate UUID wire values before using the narrower domain type. */
export function parseUuid(value:string):UUID {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new Error('Invalid UUID.');
  return value.toLowerCase() as UUID;
}
