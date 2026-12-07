import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { BSON, MongoClient } from 'mongodb';

const collections = { assets: 'file_asset', versions: 'file_version', scans: 'file_scan' };
const tables = { bindings: 'resource_binding', grants: 'document_grant', events: 'file_access_event' };
export function validate(data) {
  if (data.format !== 1) throw new Error('Unsupported Documents recovery format');
  for (const key of [...Object.keys(collections), ...Object.keys(tables)])
    if (!Array.isArray(data[key])) throw new Error('Missing Documents data: ' + key);
  const ids = (rows, key) => new Set(rows.map((row) => row[key]));
  const assets = ids(data.assets, '_id'),
    versions = ids(data.versions, '_id'),
    bindings = ids(data.bindings, 'binding_id');
  const grants = new Map(data.grants.map((g) => [g.grant_id, g.binding_id]));
  if (
    data.versions.some((v) => !assets.has(v.file_id_ref)) ||
    data.bindings.some((b) => !versions.has(b.file_version_id_ref)) ||
    data.scans.some((s) => !versions.has(s.file_version_id_ref)) ||
    data.grants.some((g) => !bindings.has(g.binding_id)) ||
    data.events.some(
      (e) => !bindings.has(e.binding_id) || (e.grant_id && grants.get(e.grant_id) !== e.binding_id),
    )
  )
    throw new Error('Unresolved Documents metadata reference');
}
async function work(action, path) {
  if (action === 'validate') return validate(JSON.parse(await readFile(path, 'utf8')));
  if (!['export', 'restore'].includes(action)) throw new Error('Expected export, validate or restore');
  const sqlUrl = process.env.POSTGRES_RUNTIME_URL,
    mongoUrl = process.env.MONGODB_RUNTIME_URL;
  if (!sqlUrl || !mongoUrl) throw new Error('Documents recovery database connections are required');
  const data = action === 'restore' ? JSON.parse(await readFile(path, 'utf8')) : { format: 1 };
  if (action === 'restore') validate(data);
  const sql = new pg.Client({ connectionString: sqlUrl });
  const mongo = new MongoClient(mongoUrl, { serverSelectionTimeoutMS: 10000 });
  await sql.connect();
  try {
    await mongo.connect();
    const db = mongo.db('roommate_documents');
    await sql.query('BEGIN');
    await sql.query('SELECT pg_advisory_xact_lock(87342311)');
    await sql.query(
      'LOCK TABLE documents.resource_binding, documents.document_grant, documents.file_access_event IN ' +
        (action === 'restore' ? 'EXCLUSIVE' : 'SHARE') +
        ' MODE',
    );
    if (action === 'export') {
      for (const [key, table] of Object.entries(tables))
        data[key] = (await sql.query('SELECT * FROM documents.' + table)).rows;
      await mongo.withSession({ snapshot: true }, async (session) => {
        for (const [key, name] of Object.entries(collections))
          data[key] = (await db.collection(name).find({}, { session }).toArray()).map((r) =>
            BSON.EJSON.serialize(r, { relaxed: false }),
          );
      });
      validate(data);
      await writeFile(path, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
    } else {
      for (const table of Object.values(tables))
        if ((await sql.query('SELECT 1 FROM documents.' + table + ' LIMIT 1')).rowCount)
          throw new Error('Restore requires empty Documents SQL tables');
      for (const [key, table] of Object.entries(tables))
        await sql.query(
          'INSERT INTO documents.' +
            table +
            ' SELECT * FROM json_populate_recordset(NULL::documents.' +
            table +
            ', $1::json)',
          [JSON.stringify(data[key])],
        );
      await mongo.withSession((session) =>
        session.withTransaction(async () => {
          for (const [key, name] of Object.entries(collections)) {
            const collection = db.collection(name);
            const existing = await collection.find({}, { session }).toArray();
            const encoded = (r) => JSON.stringify(BSON.EJSON.serialize(r, { relaxed: false }));
            if (existing.length) {
              const expected = new Map(data[key].map((r) => [r._id, JSON.stringify(r)]));
              if (
                existing.length !== expected.size ||
                existing.some((r) => expected.get(r._id) !== encoded(r))
              )
                throw new Error('Restore requires empty or identical Documents collections');
            } else if (data[key].length)
              await collection.insertMany(
                data[key].map((r) => BSON.EJSON.deserialize(r, { relaxed: false })),
                { session },
              );
          }
        }),
      );
    }
    await sql.query('COMMIT');
  } catch (err) {
    await sql.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await Promise.allSettled([mongo.close(), sql.end()]);
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await work(process.argv[2], process.argv[3]);
