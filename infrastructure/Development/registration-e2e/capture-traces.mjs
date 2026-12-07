import { subscribe } from 'node:diagnostics_channel';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const directory = process.env.REGISTRATION_TRACE_DIRECTORY;
mkdirSync(directory, { recursive: true });
const output = join(directory, process.pid + '.ndjson');
subscribe('roommate.request.trace', entry => {
  appendFileSync(output, JSON.stringify(entry) + '\n', { mode: 0o600 });
});
