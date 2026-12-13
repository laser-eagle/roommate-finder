import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';
import { z } from 'zod';
import { loadResourcePolicy } from './policy.js';

const name = z.string().regex(/^[a-z][a-z0-9_-]*$/);
const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const selection = z.array(name).nonempty();
const schema = z.strictObject({
  default: selection, services: z.record(name, selection),
  policies: z.record(name, z.record(identifier, z.array(identifier).nonempty())),
});

/**
 * Compiles the catalog and its YAML policies at startup.
 * @param directory - Policy directory. Defaults to `AUTHORIZATION_POLICY_DIR` or the bundled policies.
 * @returns A selector that takes the original audience and falls back to the catalog default.
 * @throws An error for unreadable files, invalid policies, unknown policy names or duplicate resources in a selection.
 */
export function loadPolicyBundle(directory = process.env.AUTHORIZATION_POLICY_DIR ||
    fileURLToPath(new URL('./policies/', import.meta.url))) {
  const read = (name: string) => readFileSync(join(directory, name + '.policy.yaml'), 'utf8');
  const doc = parseDocument(read('catalog'));
  if (doc.errors.length || doc.warnings.length) throw doc.errors[0] ?? doc.warnings[0];
  const catalog = schema.parse(doc.toJS({ maxAliasCount: 0 }));
  function compile(names: string[]) {
    const resources: Record<string, string[]> = Object.create(null);
    const sources = names.map(name => {
      if (!Object.hasOwn(catalog.policies, name)) throw new Error('Unknown authorization policy: ' + name);
      for (const [resource, actions] of Object.entries(catalog.policies[name])) {
        if (Object.hasOwn(resources, resource)) throw new Error('Duplicate resource: ' + resource);
        resources[resource] = actions;
      }
      return read(name);
    });
    return loadResourcePolicy(sources.join('\n---\n'), resources);
  }
  const fallback = compile(catalog.default);
  const services = new Map(Object.entries(catalog.services).map(([name, settings]) => [name, compile(settings)]));
  return (audience: string) => services.get(audience) ?? fallback;
}
