import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { loadService, services } from '../dev/workspace.js';
import { initializePostgres, createPostgresSource } from '../schema/postgresql.js';

export const uuid = () => randomUUID();
export async function postgresFixture() {
  const db = new PGlite();
  const server = new PGLiteSocketServer({ db, host:'127.0.0.1', port:0, maxConnections:8 });
  await server.start();
  const address = server.getServerConn();
  const url = address.startsWith('postgres') ? address : `postgresql://postgres:postgres@${address}/postgres`;
  const opened = new Set<DataSource>();
  const plans = [];
  async function openSource(plan) {
    const source = await createPostgresSource(plan,url);
    await source.initialize();
    opened.add(source);
    return source;
  }
  async function close() {
    for (const source of opened) if (source.isInitialized) await source.destroy();
    await server.stop();
    await db.close();
  }
  try {
    for (const service of await services()) {
      for (const plan of (await loadService(service)).plans.filter(p => p.store === 'postgresql')) {
        const source = await openSource(plan);
        try {
          await initializePostgres(source,plan);
        } finally { await source.destroy(); }
        plans.push(plan);
      }
    }
  } catch (error) { await close(); throw error; }
  async function insert(table, overrides = {}) {
    const [schema, name] = table.split('.');
    const columns = (await db.query<Record<string, string>>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position`, [schema, name])).rows;
    const record = {};
    for (const col of columns) {
      const key = col.column_name;
      if (key in overrides) { record[key] = overrides[key]; continue; }
      if (col.column_default || col.is_nullable === 'YES') continue;
      const defaults = { uuid: uuid(), text: 'test', integer: 1, bigint: 100, numeric: 1, boolean: true,
        'timestamp with time zone': '2026-11-19T12:00:00Z', date: '2026-11-19', jsonb: {} };
      record[key] = defaults[col.data_type];
      if (key === 'currency') record[key] = 'USD';
      if (key === 'normalized_email') record[key] = `${uuid()}@example.test`;
      if (['operation_key','idempotency_key','token_hash'].includes(key)) record[key] = uuid();
    }
    if (table === 'accounts.account') {
      return db.transaction(async tx => {
        const reserved=(await tx.query<{id:number}>("SELECT nextval(pg_get_serial_sequence('accounts.account_email','id'))::integer id")).rows[0].id;
        record['primary_email_id']=reserved;
        const keys=Object.keys(record);
        const result=await tx.query<Record<string,any>>(`INSERT INTO accounts.account (${keys.map(k=>`"${k}"`).join(',')}) VALUES (${keys.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING *`,Object.values(record));
        await tx.query('INSERT INTO accounts.account_email (id,account_id,normalized_email,added_at) VALUES ($1,$2,$3,$4)',[reserved,result.rows[0].id,`${uuid()}@example.test`,record['created_at']]);
        return result.rows[0];
      });
    }
    const keys=Object.keys(record);
    const result = await db.query<Record<string, any>>(`INSERT INTO ${schema}.${name} (${keys.map(k => `"${k}"`).join(',')}) VALUES (${keys.map((_,i) => '$'+(i+1)).join(',')}) RETURNING *`, Object.values(record));
    return result.rows[0];
  }
  return { db, url, plans, insert, openSource, close };
}
