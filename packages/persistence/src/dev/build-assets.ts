#!/usr/bin/env node
import { cp, mkdir, readdir, realpath, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadManifest } from '../schema/catalog.js';
import type { Manifest } from '../schema/types.js';

export async function buildAssets(serviceRoot: string): Promise<void> {
  const source = join(serviceRoot, 'src/persistence');
  const output = join(serviceRoot, 'dist/persistence');
  // Validate ownership before copying schema assets.
  const { manifest } = await loadManifest(source);
  async function copyData(from: string, to: string): Promise<void> {
    await mkdir(to, { recursive:true });
    for (const entry of await readdir(from, { withFileTypes:true })) {
      if (entry.name === '_imp') continue;
      if (entry.isDirectory()) await copyData(join(from, entry.name), join(to, entry.name));
      else if (entry.name.endsWith('.json') && entry.name !== 'manifest.json') await cp(join(from, entry.name), join(to, entry.name));
    }
  }
  await copyData(source, output);
  const compiled = structuredClone(manifest) as Manifest;
  compiled.format = 'compiled';
  const js = (value: string) => value.replace(/\.ts$/, '.js');
  for (const config of Object.values(compiled.stores)) {
    if (config.dataSource) config.dataSource = js(config.dataSource);
    if (config.entities) config.entities = js(config.entities);
    if (config.bootstrap) config.bootstrap = js(config.bootstrap);
    if (config.afterInitialize) config.afterInitialize = js(config.afterInitialize);
    if (config.definition) config.definition = js(config.definition);
  }
  await writeFile(join(output, 'manifest.json'), JSON.stringify(compiled, null, 2) + '\n');
}

if (process.argv[1] && await realpath(resolve(process.argv[1])) === await realpath(fileURLToPath(import.meta.url))) {
  await buildAssets(process.cwd());
}
