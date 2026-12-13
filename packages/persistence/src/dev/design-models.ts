export interface ModelField { type:string; name:string; pk:boolean }
export interface JsonSchema { title?:string; properties?:Record<string, unknown> }

export function modelEntities(text:string):Map<string, Map<string, ModelField[]>> {
  const stores = new Map<string, Map<string, ModelField[]>>();
  for (const section of text.split('\n## ')) {
    const store = ['postgresql','mongodb','neo4j'].find(name => section.split('\n')[0]!.toLowerCase().includes(name));
    if (!store) continue;
    const entities = stores.get(store) || new Map<string, ModelField[]>();
    for (const [, block] of section.matchAll(/```mermaid\r?\n([\s\S]*?)```/g)) {
      for (const [, name, fields] of block!.matchAll(/    ([A-Z_]+) \{\r?\n([\s\S]*?)    \}/g)) {
        if (name!.endsWith('_REF')) continue;
        const parsed = [...fields!.matchAll(/^\s*(\w+) (\w+)(?: ([A-Z,]+))?/gm)].map(match => ({ type:match[1]!, name:match[2]!, pk:(match[3] || '').includes('PK') }));
        if (!entities.has(name!) || entities.get(name!)!.length < parsed.length) entities.set(name!, parsed);
      }
    }
    stores.set(store, entities);
  }
  return stores;
}

export function findSchema(value:unknown, title:string, embedded = false):{schema:JsonSchema; embedded:boolean} | null {
  if (!value || typeof value !== 'object') return null;
  if ('title' in value && value.title === title) return { schema:value as JsonSchema, embedded };
  for (const [key, child] of Object.entries(value)) {
    const found = findSchema(child, title, embedded || key === 'properties');
    if (found) return found;
  }
  return null;
}
