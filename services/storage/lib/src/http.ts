import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { objectKey, matchesSecret, StorageError, type ObjectInfo, type ObjectStore } from './object-store.js';

export class HttpStore implements ObjectStore {
  constructor(
    private endpoint: string,
    private token: string,
  ) {}
  private async request(path: string, method: string, source?: Readable) {
    const options = {
      method,
      headers: { authorization: 'Bearer ' + this.token },
      body: source,
      duplex: 'half',
      redirect: 'error',
    };
    const res = await fetch(new URL('/objects' + path, this.endpoint), options as unknown as RequestInit);
    if (!res.ok) {
      await res.body?.cancel();
      throw new StorageError(res.status, 'Storage request failed');
    }
    return res;
  }
  async put(key: string, source: Readable): Promise<ObjectInfo> {
    return (await this.request('/' + objectKey(key), 'PUT', source)).json();
  }
  async stat(key: string): Promise<ObjectInfo> {
    return (await this.request('/' + objectKey(key) + '/stat', 'GET')).json();
  }
  async get(key: string) {
    const res = await this.request('/' + objectKey(key), 'GET');
    return Readable.fromWeb(res.body! as Parameters<typeof Readable.fromWeb>[0]);
  }
  async delete(key: string) {
    await this.request('/' + objectKey(key), 'DELETE');
  }
  async *keys() {
    const res = await this.request('', 'GET');
    const { createInterface } = await import('node:readline');
    const stream = Readable.fromWeb(res.body! as Parameters<typeof Readable.fromWeb>[0]);
    try {
      for await (const key of createInterface({ input: stream })) yield objectKey(key);
    } finally {
      stream.destroy();
    }
  }
}
export async function serveObjects(
  store: ObjectStore,
  token: string,
  req: IncomingMessage,
  res: ServerResponse,
) {
  if (
    !matchesSecret((req.headers.authorization ?? '').replace(/^Bearer /, ''), token) ||
    !req.headers.authorization?.startsWith('Bearer ')
  )
    throw new StorageError(401, 'Storage credential required');
  const path = new URL(req.url!, 'http://localhost').pathname.split('/');
  const [, route, key, operation] = path;
  if (route !== 'objects' || path.length > 4) throw new StorageError(404, 'Unknown object route');
  if (!key && req.method === 'GET' && path.length === 2) {
    res.setHeader('content-type', 'text/plain');
    async function* lines() {
      for await (const name of store.keys()) yield name + '\n';
    }
    await pipeline(Readable.from(lines()), res);
    return;
  }
  objectKey(key ?? '');
  if (operation === 'stat' && req.method === 'GET') return json(res, await store.stat(key));
  if (operation !== undefined) throw new StorageError(404, 'Unknown object operation');
  switch (req.method) {
    case 'GET': {
      const input = await store.get(key);
      res.setHeader('content-type', 'application/octet-stream');
      await pipeline(input, res);
      return;
    }
    case 'PUT':
      return json(res, await store.put(key, req));
    case 'DELETE':
      await store.delete(key);
      res.writeHead(204).end();
      return;
    default:
      throw new StorageError(405, 'Unsupported method');
  }
}
export function json(res: ServerResponse, value: unknown, status = 200) {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
}
export function httpError(res: ServerResponse, err: unknown) {
  if (res.headersSent || res.destroyed) {
    res.destroy();
    return;
  }
  const known = err instanceof StorageError;
  if (!known) console.error('Storage operation failed:', (err as Error).name, (err as Error).message);
  json(res, { error: known ? err.message : 'Storage operation failed' }, known ? err.status : 503);
}
