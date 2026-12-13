import http from 'node:http';
import https from 'node:https';
import { readFileSync } from 'node:fs';

const upstream = process.env.COORDINATOR_SOCKET ? { socketPath: '/relay/coordinator.sock' } :
  { hostname: 'host.docker.internal', port: Number(process.env.COORDINATOR_PORT) };

function forward(matches) {
  return (req, res) => {
    if (req.method !== 'POST' || !matches.test(req.url)) return res.writeHead(404).end();
    const target = http.request({ ...upstream, path: req.url, method: 'POST', timeout: 15000,
      headers: { 'content-type': 'application/json', authorization: req.headers.authorization || '' } }, reply => {
      res.writeHead(reply.statusCode, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      reply.pipe(res);
    });
    target.on('timeout', () => target.destroy());
    target.on('error', () => { if (!res.headersSent) res.writeHead(503); res.end(); });
    res.on('close', () => target.destroy());
    req.pipe(target);
  };
}
https.createServer({ key: readFileSync('/identity/tls.key'), cert: readFileSync('/trust/hub.pem') },
  forward(/^\/devices\/enroll$/)).listen(8443, '0.0.0.0');
http.createServer(forward(/^\/devices\/[a-f0-9-]{36}\/heartbeat$/)).listen(3024, '10.78.0.1');
