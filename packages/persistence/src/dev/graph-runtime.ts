import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { MongoClient } from 'mongodb';
import { createPostgresSource } from '../schema/postgresql.js';
import type { SchemaPlan } from '../schema/types.js';
import { repository } from './workspace.js';

// A MongoDB source only needs a runtime credential when its mapping is enabled.
export async function prepareGraphRuntime(plan: SchemaPlan, env: { POSTGRES_URL: string; MONGODB_URL?: string; NEO4J_URL: string },
  directory = join(repository, '.secrets')) {
  const file = join(directory, 'graph-database.env');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const source = await createPostgresSource(plan, env.POSTGRES_URL);
  const mappings: Record<string, { kind: string; collection?: string }[]> =
    JSON.parse(await readFile(join(plan.directory, 'mappings.json'), 'utf8'));
  const usesListings = Object.values(mappings).flat().some(m => m.kind === 'Listing' && m.collection === 'listing');
  let mongo: MongoClient | undefined;
  const login = 'roommate_local_graph';
  await source.initialize();
  try {
    await source.transaction(async db => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('roommate-graph-credentials'))");
      let prior: Record<string,string> = {};
      try { prior = parseEnv(await readFile(file, 'utf8')) as Record<string,string>; }
      catch (err) { if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err; }
      const password = (key: string) => {
        const value = URL.parse(prior[key] || '')?.password;
        return value && /^[a-f0-9]{64}$/.test(value) ? value : randomBytes(32).toString('hex');
      };
      const pgPass = password('POSTGRES_RUNTIME_URL');
      const rows = await db.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [login]);
      await db.query(`${rows.length ? 'ALTER' : 'CREATE'} ROLE ${login} LOGIN INHERIT NOSUPERUSER
        NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${pgPass}'`);
      await db.query(`GRANT roommate_graph_runtime TO ${login}`);
      const sqlUrl = new URL(env.POSTGRES_URL);
      sqlUrl.username = login;
      sqlUrl.password = pgPass;
      const settings = [`POSTGRES_RUNTIME_URL=${sqlUrl.href}`];
      if (usesListings || (prior.GRAPH_LISTINGS_MONGODB_URL && env.MONGODB_URL)) {
        if (!env.MONGODB_URL) throw new Error('Graph listing projection requires MONGODB_URL.');
        mongo = new MongoClient(env.MONGODB_URL, { serverSelectionTimeoutMS: 5000 });
        const listings = mongo.db('roommate_listings');
        const { roles } = await listings.command({ rolesInfo: login });
        if (usesListings) {
          const privileges = [{ resource: { db: 'roommate_listings', collection: 'listing' }, actions: ['find','changeStream'] }];
          await listings.command({ [roles.length ? 'updateRole' : 'createRole']: login, privileges, roles: [] });
          const { users } = await listings.command({ usersInfo: login });
          const mongoPass = password('GRAPH_LISTINGS_MONGODB_URL');
          await listings.command({ [users.length ? 'updateUser' : 'createUser']: login, pwd: mongoPass, roles: [login] });
          const mongoUrl = new URL(env.MONGODB_URL);
          mongoUrl.username = login;
          mongoUrl.password = mongoPass;
          mongoUrl.searchParams.set('authSource', 'roommate_listings');
          settings.push(`GRAPH_LISTINGS_MONGODB_URL=${mongoUrl.href}`);
        } else if (roles.length) {
          await listings.command({ updateRole: login, privileges: [], roles: [] });
        }
      }
      if (!env.MONGODB_URL && prior.GRAPH_LISTINGS_MONGODB_URL) {
        settings.push('GRAPH_LISTINGS_MONGODB_URL=' + prior.GRAPH_LISTINGS_MONGODB_URL);
      }
      const tmp = file + '.' + randomUUID() + '.tmp';
      await writeFile(tmp, [...settings,
        `NEO4J_RUNTIME_URL=${env.NEO4J_URL}`, 'NEO4J_RUNTIME_AUTH=none', ''].join('\n'), { mode: 0o600, flag: 'wx' });
      await rename(tmp, file);
    });
  } finally { await Promise.allSettled([source.destroy(), mongo?.close()]); }
}
