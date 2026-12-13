import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/node.js', ['node.js', 'text/javascript; charset=utf-8']],
  ['/node.css', ['node.css', 'text/css; charset=utf-8']],
]);

export function nodeDashboard(status, setup) {
  return createServer({ requestTimeout: 20000, headersTimeout: 10000 }, async (req, res) => {
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('content-security-policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const json = (code, value) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    const host = req.headers.host;
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host || ''))
      return json(403, { error: 'Open the dashboard through localhost' });
    try {
      if (req.method === 'GET') {
        if (req.url === '/api/status') return json(200, status());
        const asset = assets.get(req.url);
        if (asset) {
          const data = await readFile(new URL('../web/' + asset[0], import.meta.url));
          return res.writeHead(200, { 'content-type': asset[1] }).end(data);
        }
      }
      if (req.method !== 'POST' || req.url !== '/api/setup') return json(404, { error: 'Page not found' });
      if (req.headers.origin !== 'http://' + host || req.headers['x-requested-with'] !== 'GarageNode' ||
        req.headers['content-type']?.split(';')[0] !== 'application/json')
        return json(403, { error: 'Open the local setup page to connect this node' });
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) return json(413, { error: 'Setup request too large' });
        chunks.push(chunk);
      }
      let fields;
      try { fields = JSON.parse(Buffer.concat(chunks)); } catch { return json(400, { error: 'Invalid setup request' }); }
      if (!fields || ['url', 'key', 'zone', 'capacity'].some(k => typeof fields[k] !== 'string' || !fields[k]))
        return json(400, { error: 'Enter the coordinator URL, join key, zone, and capacity' });
      await setup({ STORAGE_COORDINATOR_URL: fields.url, STORAGE_JOIN_KEY: fields.key,
        STORAGE_ZONE: fields.zone, STORAGE_CAPACITY_GIB: fields.capacity });
      return json(200, status());
    } catch (err) {
      return json(err.status || 500, { error: err.publicMessage || 'The node could not complete the request' });
    }
  });
}
