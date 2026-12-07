import { currentCollections } from '../schema/collections.js';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { join, resolve, relative } from 'node:path';
import { repository, loadService, services } from './workspace.js';
import { graphStatements } from '../schema/neo4j.js';
import { createPostgresSource } from '../schema/postgresql.js';
import { inspectDataSource } from './schema-inspector.js';
import { modelEntities, findSchema } from './design-models.js';

async function walk(path:string):Promise<string[]> {
  const result:string[] = [];
  for (const entry of await readdir(path, { withFileTypes:true })) {
    if (['node_modules','.cache','dist','dist-test','.git'].includes(entry.name)) continue;
    const file = join(path, entry.name);
    if (entry.isDirectory()) result.push(...await walk(file)); else result.push(file);
  }
  return result;
}

const totals = { services:0, domainOwners:0, postgresTables:0, mongoCollections:0, graphStatements:0, files:0, links:0, maxLines:0 };
const shared = join(repository, 'packages/persistence');
const files = await walk(shared);
for (const service of await services()) {
  totals.services++;
  const owner = await loadService(service);
  await loadService(service, true); // Validate both source and compiled ownership.
  const base = join(repository, 'services', service);
  const persistence = join(base, 'src/persistence');
  if (['authorization', 'geoip', 'storage'].includes(service)) {
    assert.equal(owner.plans.length, 0);
    continue;
  }
  const erd = join(base, '_design', `${service}.erd.md`);
  const models = modelEntities((await readFile(erd, 'utf8')).replaceAll('\r\n','\n'));
  files.push(erd, join(base, 'README.md'), join(base, 'package.json'));
  if (['gateway','web'].includes(service)) { assert.equal(owner.plans.length, 0); continue; }
  totals.domainOwners++;
  files.push(...await walk(join(base, 'src')));
  files.push(join(base, '_imp', `${service.split('_').map(part => part[0]!.toUpperCase()+part.slice(1)).join('')}.imp.md`));
  const packageJson = JSON.parse(await readFile(join(base, 'package.json'), 'utf8'));
  assert.equal(packageJson.dependencies['@roommate/persistence'], 'workspace:*');
  for (const plan of owner.plans) {
    if (plan.store === 'postgresql') {
      const source = await inspectDataSource(await createPostgresSource(plan));
      assert.equal(source.options.synchronize, false);
      assert.equal(source.options.migrationsRun, false);
      const tables = new Map(source.entityMetadatas.map(entity => [entity.tableName, entity]));
      assert.equal(tables.size, models.get('postgresql')!.size);
      totals.postgresTables += tables.size;
      for (const [entity, fields] of models.get('postgresql')!) {
        assert.ok(tables.has(entity.toLowerCase()), `${service}: missing ${entity}`);
        const metadata = tables.get(entity.toLowerCase())!;
        assert.equal(metadata.schema, plan.config.namespace);
        assert.ok(!metadata.tableName.endsWith('_ref'));
        for (const field of fields) assert.ok(metadata.columns.some(column => column.databaseName === field.name), `${service}: missing ${entity}.${field.name}`);
        for (const key of metadata.foreignKeys) assert.equal(key.referencedEntityMetadata.schema, plan.config.namespace);
        await access(join(persistence, 'postgresql/entities', `${metadata.tableName}.entity.ts`));
      }
      assert.equal(source.migrations.length, 0);
    }
    if (plan.store === 'mongodb') {
      const definitions = currentCollections(plan);
      totals.mongoCollections += definitions.length;
      for (const definition of definitions) await access(join(persistence, 'mongodb/repositories', `${definition.collection}.repository.ts`));
      for (const [entity, fields] of models.get('mongodb')!) {
        const located = definitions.map(collection => findSchema(collection.schema, entity)).find(Boolean);
        assert.ok(located, `${service}: missing MongoDB ${entity}`);
        for (const field of fields) {
          const key = field.pk && !located.embedded ? '_id' : field.name;
          assert.ok(located.schema.properties?.[key], `${service}: missing MongoDB ${entity}.${key}`);
        }
      }
    }
    if (plan.store === 'neo4j') {
      {
        const statements = graphStatements(plan.source, service);
        totals.graphStatements += statements.length;
        for (const node of plan.contract.nodes) assert.ok(statements.some(statement => statement.label === node.label && statement.property === node.key));
        for (const edge of plan.contract.relationships) assert.ok(statements.some(statement => statement.label === edge.type && statement.property === edge.key));
      }
    }
  }
}
for (const file of [...new Set(files)]) {
  const text = await readFile(file, 'utf8');
  const lines = text.trimEnd().split(/\r?\n/).length;
  // Generated lockfiles are exempt by the repository owner's explicit decision.
  if (!file.endsWith('pnpm-lock.yaml')) assert.ok(lines <= 550, `${file}: ${lines} lines`);
  totals.maxLines = Math.max(totals.maxLines, lines); totals.files++;
  assert.ok(!/\.(mjs|cjs|sql)$/.test(file), `Unexpected implementation outside TypeScript: ${file}`);
  if (file.endsWith('.ts')) {
    assert.ok(relative(repository, file).replaceAll('\\','/').includes('/src/'), `Code outside src: ${file}`);
    assert.ok(!/from\s+['"][^'"]*(?:tools\/|node_modules\/)/.test(text), `Invalid implementation import: ${file}`);
    if (file.startsWith(join(shared, 'src')) && !file.includes(`${join('src', 'test')}`) && !file.includes(`${join('src', 'dev')}`)) {
      assert.ok(!text.includes('/services/'), `Shared runtime must not discover service code: ${file}`);
    }
  }
  if (file.endsWith('.md')) {
    for (const match of text.matchAll(/!?\[[^\]]*\]\((?:<([^>]+)>|([^\s\)]+))\)/g)) {
      const link = match[1] || match[2]!;
      if (/^(https?:|#|mailto:)/.test(link)) continue;
      await access(resolve(file, '..', link.split('#')[0]!)); totals.links++;
    }
  }
}
assert.equal(totals.services, 25); assert.equal(totals.domainOwners, 20);
assert.equal(totals.postgresTables, 116); assert.equal(totals.mongoCollections, 37);
console.log(JSON.stringify(totals, null, 2));
