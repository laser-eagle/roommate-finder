import { readFile, readdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertIdentifier, loadManifest } from '../schema/catalog.js';
import type { Owner, SchemaPlan } from '../schema/types.js';

// Workspace discovery is build/test tooling. Runtime modules always receive their own directory explicitly.
export const repository = fileURLToPath(new URL('../../../../', import.meta.url));
export async function services():Promise<string[]> {
  const entries=(await readdir(join(repository,'services'),{withFileTypes:true})).filter(entry=>entry.isDirectory());
  const packages=await Promise.all(entries.map(async entry=>{
    try {await access(join(repository,'services',entry.name,'package.json'));return entry.name;} catch {return null;}
  }));
  return packages.filter((name):name is string=>name!==null).sort();
}
export async function loadService(service:string, source = false):Promise<Owner> {
  assertIdentifier(service);
  const base = join(repository, 'services', service);
  const manifest = JSON.parse(await readFile(join(base, 'src/persistence/manifest.json'), 'utf8'));
  return loadManifest(join(base, source || !Object.keys(manifest.stores).length ? 'src' : 'dist', 'persistence'), service);
}

export async function loadWorkspaceSchemaPlans(): Promise<SchemaPlan[]> {
  const owners = await Promise.all((await services()).map(service => loadService(service)));
  return owners.flatMap(owner => owner.plans);
}
