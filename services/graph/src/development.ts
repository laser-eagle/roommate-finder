import { buildAssets } from '@roommate/persistence/build';
import { fileURLToPath } from 'node:url';
await buildAssets(fileURLToPath(new URL('../', import.meta.url)));
await import(new URL('../mappings.mjs', import.meta.url).href);
await import('./main.js');
