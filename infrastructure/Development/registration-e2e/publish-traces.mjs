import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { request } from 'node:https';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { saveDeveloperTraces } from './save-developer-traces.mjs';
import { stopDisposableDatabases } from './disposable-databases.mjs';

const credentials = new URL('../../../.secrets/registration-telemetry/', import.meta.url);
const stagingPanel = 'https://admin.roommatefinder.staging';
const traceRoot = fileURLToPath(new URL('../../../.temp/registration-traces', import.meta.url));

function upload(events, token, ca) {
  const body = Buffer.from(JSON.stringify(events));
  return new Promise((resolve, reject) => {
    const call = request(stagingPanel + '/api/trace-import/registration', {
      method: 'POST', ca, signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', 'Content-Length': body.length, Authorization: 'Bearer ' + token },
    }, response => {
      response.resume();
      response.on('end', () => response.statusCode === 200 ? resolve() : reject(Error('HTTP ' + response.statusCode)));
      response.on('error', reject);
    });
    call.on('error', reject);
    call.end(body);
  });
}

export async function publish(directory, target) {
  if (!existsSync(directory)) throw Error('No registration trace capture directory found: ' + directory);
  const groups = new Map();
  for (const name of readdirSync(directory).filter(name => name.endsWith('.ndjson'))) {
    for (const line of readFileSync(join(directory, name), 'utf8').split('\n').filter(Boolean)) {
      const event = JSON.parse(line);
      if (!groups.has(event.traceId)) groups.set(event.traceId, []);
      groups.get(event.traceId).push(event);
    }
  }
  console.log('Registration trace files:', directory);
  if (!groups.size) throw Error('The test services produced no application trace events.');
  for (const events of groups.values()) {
    events.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }
  let panel;
  if (target === 'developer') {
    saveDeveloperTraces(join(traceRoot, 'developer', 'dashboard'), groups);
    panel = 'https://admin.roommatefinder.local';
  } else if (target === 'staging') {
    const tokenFile = new URL('token', credentials);
    if (!existsSync(tokenFile)) {
      console.warn('Traces saved locally. Staging publishing requires .secrets/registration-telemetry/token and ca.crt.');
      return;
    }
    const token = readFileSync(tokenFile, 'utf8').trim();
    const ca = readFileSync(new URL('ca.crt', credentials));
    for (const events of groups.values()) await upload(events, token, ca);
    panel = stagingPanel;
  } else {
    throw Error('Unknown trace dashboard.');
  }
  for (const [id, events] of groups) {
    if (events.some(e => e.event === 'http.request.completed' && e.method === 'POST' && e.route === '/registration')) {
      console.log('Registration request:', panel + '/admin/traces#' + id);
    }
  }
  console.log('Published', groups.size, 'application traces.');
}

export default async function teardown(config) {
  try { await publish(config.metadata.traceDirectory, config.metadata.target); }
  finally { stopDisposableDatabases(config.metadata.traceDirectory); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { target: { type: 'string' } } });
  if (positionals.length !== 1) throw Error('Supply the saved registration trace directory.');
  const parent = dirname(resolve(positionals[0]));
  const savedTarget = ['developer', 'staging'].find(name => parent === join(traceRoot, name));
  if (savedTarget && values.target && savedTarget !== values.target) {
    throw Error(`This run belongs to the ${savedTarget} dashboard.`);
  }
  // Older runs have no environment in their path. Keep them local unless explicitly marked for staging.
  await publish(positionals[0], savedTarget ?? values.target ?? 'developer');
}
