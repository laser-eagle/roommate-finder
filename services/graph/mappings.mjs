import { readFile, writeFile } from 'node:fs/promises';

// Distribute the owners' declarations with graph so a deployed worker is self-contained.
const active = {};
for (const owner of ['accounts', 'profiles']) {
  active[owner] = JSON.parse(await readFile(new URL('../' + owner + '/src/persistence/graph-mapping.json', import.meta.url), 'utf8'));
}
await writeFile(new URL('./dist/persistence/mappings.json', import.meta.url), JSON.stringify(active));
