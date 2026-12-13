import { fileURLToPath } from 'node:url';
import { buildAssets } from '@roommate/persistence/build';

// Nest watch rebuilds dist before restarting this development entry point.
await buildAssets(fileURLToPath(new URL('../', import.meta.url)));
await import('./main.js');
