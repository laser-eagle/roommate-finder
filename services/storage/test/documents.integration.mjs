import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes, randomUUID, generateKeyPairSync } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { createContextSigner, createContextVerifier } from '@roommate/service-runtime/request-context';
const docs = new URL('../../documents/', import.meta.url);
const requireDocs = createRequire(new URL('package.json', docs));
const { MongoClient } = requireDocs('mongodb'),
  { Client } = requireDocs('pg');
const exec = promisify(execFile);
const docker = async (...args) =>
  (await exec('docker', args, { timeout: 30000, windowsHide: true })).stdout.trim();
async function wait(work) {
  const until = Date.now() + 40000;
  for (;;) {
    try {
      return await work();
    } catch (e) {
      if (Date.now() > until) throw e;
      await delay(450);
    }
  }
}
async function service(services, name, env, cwd) {
  const file = fileURLToPath(new URL('../../' + name + '/dist/main.js', import.meta.url));
  const proc = spawn(process.execPath, [file], {
    cwd,
    env: { ...process.env, ...env, PORT: env.PORT || '0', HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  services.push(proc);
  let logs = '';
  const capture = (b) => {
    logs = (logs + b.toString()).slice(-12000);
  };
  proc.stdout.on('data', capture);
  proc.stderr.on('data', capture);
  return wait(() => {
    const match = logs.match(/listening at (http:\/\/[^\s\x1b]+)/i);
    if (match) return match[1];
    if (proc.exitCode !== null) throw Error('Service exited ' + name + ': ' + logs);
    throw Error('Waiting for ' + name + ': ' + logs);
  });
}
test(
  'authorized document upload, immutable migration and restore including access grants',
  { timeout: 150000 },
  async (t) => {
    const name = 'rf-doc-storage-' + randomBytes(4).toString('hex'),
      root = await mkdtemp(join(tmpdir(), name)),
      services = [],
      containers = [];
    const password = randomBytes(20).toString('hex');
    let sql, mongo;
    t.after(async () => {
      for (const child of services.reverse())
        if (child.exitCode === null && child.signalCode === null) {
          const ended = once(child, 'exit');
          child.kill();
          await ended;
        }
      await sql?.end();
      await mongo?.close();
      for (const container of containers) await docker('rm', '-fv', container);
      await rm(root, { recursive: true, force: true });
    });
    await docker(
      'run',
      '-d',
      '--name',
      name + '-pg',
      '-e',
      'POSTGRES_PASSWORD=' + password,
      '-p',
      '127.0.0.1::5432',
      'postgres:18',
    );
    containers.push(name + '-pg');
    await docker(
      'run',
      '-d',
      '--name',
      name + '-mongo',
      '-p',
      '127.0.0.1::27017',
      'mongo:8.0',
      '--replSet',
      'rs0',
      '--bind_ip_all',
    );
    containers.push(name + '-mongo');
    const pgUrl =
      'postgresql://postgres:' +
      password +
      '@' +
      (await docker('port', name + '-pg', '5432/tcp')) +
      '/postgres';
    const mongoUrl =
      'mongodb://' +
      (await docker('port', name + '-mongo', '27017/tcp')) +
      '/?replicaSet=rs0&directConnection=true';
    await wait(() =>
      docker(
        'exec',
        name + '-mongo',
        'mongosh',
        '--quiet',
        '--eval',
        'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})',
      ),
    );
    await wait(async () =>
      assert.equal(
        await docker('exec', name + '-mongo', 'mongosh', '--quiet', '--eval', 'db.hello().isWritablePrimary'),
        'true',
      ),
    );
    sql = new Client({ connectionString: pgUrl });
    await sql.connect();
    mongo = new MongoClient(mongoUrl);
    await mongo.connect();
    const db = mongo.db('roommate_documents');
    await exec(process.execPath, [fileURLToPath(new URL('dist/persistence/initialize.js', docs)), 'init'], {
      cwd: root,
      env: { ...process.env, POSTGRES_URL: pgUrl, MONGODB_URL: mongoUrl },
      timeout: 30000,
    });
    const runtime = { POSTGRES_RUNTIME_URL: pgUrl, MONGODB_RUNTIME_URL: mongoUrl };
    const publicKeys = {},
      privateKeys = {};
    for (const n of ['gateway', 'documents', 'listings', 'storage']) {
      const key = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      publicKeys[n] = key.publicKey.export({ type: 'spki', format: 'pem' });
      privateKeys[n] = key.privateKey.export({ type: 'pkcs8', format: 'pem' });
    }
    const env = {
      SERVICE_CONTEXT_PUBLIC_KEYS: JSON.stringify(publicKeys),
      ...runtime,
      STORAGE_SERVICE_TOKEN: randomBytes(32).toString('hex'),
      STORAGE_ADMIN_TOKEN: randomBytes(32).toString('hex'),
      STORAGE_PANEL_TOKEN: randomBytes(32).toString('hex'),
      STORAGE_BACKEND: 'filesystem',
      STORAGE_ROOT: join(root, 'live'),
      STORAGE_STATE: join(root, 'control.db'),
      NEXT_BACKEND: 'filesystem',
      NEXT_ROOT: join(root, 'replacement'),
      BACKUP_BACKEND: 'filesystem',
      BACKUP_ROOT: join(root, 'offsite'),
    };
    const portProbe = createServer().listen(0, '127.0.0.1');
    await once(portProbe, 'listening');
    const documentsPort = String(portProbe.address().port);
    await new Promise(done => portProbe.close(done));
    const storage = await service(services, 'storage', { ...env, SERVICE_CONTEXT_PRIVATE_KEY: privateKeys.storage,
      DOCUMENTS_URL: 'http://127.0.0.1:' + documentsPort }, root);
    const auth = await service(services, 'authorization', env, root);
    const endpoint = await service(
      services,
      'documents',
      {
        ...env,
        AUTHORIZATION_URL: auth,
        PORT: documentsPort,
        STORAGE_URL: storage,
        SERVICE_CONTEXT_PRIVATE_KEY: privateKeys.documents,
      },
      root,
    );
    const admin = async (path, method = 'POST') => {
      const res = await fetch(storage + '/admin/' + path, {
        method,
        headers: { authorization: 'Bearer ' + env.STORAGE_ADMIN_TOKEN },
      });
      assert.ok(res.ok, await res.clone().text());
      return res.json();
    };
    await wait(async () => assert.ok((await admin('status', 'GET')).lastBackup));
    const signer = (n) => createContextSigner(n, { SERVICE_CONTEXT_PRIVATE_KEY: privateKeys[n] });
    const owner = randomUUID(),
      recipient = randomUUID(),
      asset = randomUUID(),
      version = randomUUID(),
      binding = randomUUID(),
      grant = randomUUID();
    const url = endpoint + '/internal/documents/assets/' + asset + '/versions/' + version;
    const put = await fetch(url, {
      method: 'PUT',
      headers: {
        authorization: 'Bearer ' + (await signer('gateway').actor('documents', owner)),
        'content-type': 'application/octet-stream',
      },
      body: 'signed lease',
    });
    assert.ok(put.ok, await put.clone().text());
    await db
      .collection('file_scan')
      .insertOne({
        _id: randomUUID(),
        file_version_id_ref: version,
        scanner_version: 'test',
        outcome: 'clean',
        checked_at: new Date(),
        schema_version: 1,
      });
    await db.collection('file_asset').updateOne({ _id: asset }, { $set: { status: 'ready' } });
    await sql.query(
      "INSERT INTO documents.resource_binding VALUES ($1,$2,'listings','Listing',$3,'private',now(),NULL)",
      [binding, version, randomUUID()],
    );
    await sql.query("INSERT INTO documents.document_grant VALUES ($1,$2,$3,$4,'read',now(),NULL,NULL)", [
      grant,
      binding,
      recipient,
      owner,
    ]);
    const get = async (actor) => {
      const parent = await createContextVerifier(
        'listings',
        env,
      )('Bearer ' + (await signer('gateway').actor('listings', actor)));
      const token = await signer('listings').delegate('documents', parent);
      return fetch(endpoint + '/internal/documents/bindings/' + binding + '/bytes', {
        headers: { authorization: 'Bearer ' + token },
      });
    };
    assert.equal(await (await get(recipient)).text(), 'signed lease');
    assert.equal((await get(randomUUID())).status, 403);
    const objectKey = (await db.collection('file_version').findOne({ _id: version })).storage_key;
    const panelHeaders = { authorization: 'Bearer ' + env.STORAGE_ADMIN_TOKEN, 'x-storage-device': 'vpn:42',
      'x-storage-panel': env.STORAGE_PANEL_TOKEN };
    const panelFile = () => fetch(storage + '/admin/files/' + objectKey, { headers: panelHeaders });
    assert.equal((await panelFile()).status, 403);
    await exec(process.execPath, [fileURLToPath(new URL('../dist/operator-grant.js', import.meta.url)), 'grant', 'vpn:42'],
      { cwd: root, env: { ...process.env, ...env } });
    const page = await fetch(storage + '/admin/files?q=' + asset, { headers: panelHeaders });
    assert.equal((await fetch(storage + '/admin/files', { headers: { ...panelHeaders, 'x-storage-panel': '' } })).status, 403);
    assert.equal(page.status, 200, await page.clone().text());
    assert.equal((await page.json()).files[0].name, asset);
    assert.equal(await (await panelFile()).text(), 'signed lease');
    const direct = await fetch(endpoint + '/internal/documents/operator-files/' + objectKey + '/bytes',
      { headers: { authorization: 'Bearer ' + await signer('storage').service('documents') } });
    assert.equal(direct.status, 403);
    await db.collection('file_scan').updateOne({ file_version_id_ref: version }, { $set: { outcome: 'infected' } });
    assert.equal((await panelFile()).status, 403);
    await db.collection('file_scan').updateOne({ file_version_id_ref: version }, { $set: { outcome: 'clean' } });
    const audit = new DatabaseSync(env.STORAGE_STATE, { readOnly: true });
    try {
      const events = audit.prepare('SELECT outcome FROM file_audit WHERE actor=? AND object=?').all('vpn:42', objectKey);
      assert.ok(events.some(e => e.outcome === 'completed'));
      assert.ok(events.filter(e => e.outcome === 'denied').length >= 2);
    } finally { audit.close(); }
    assert.equal((await admin('migrate')).objects, 1);
    assert.equal(await (await get(recipient)).text(), 'signed lease');
    const { snapshot } = await admin('backup');
    const v = await db.collection('file_version').findOne({ _id: version });
    const deleted = await fetch(storage + '/objects/' + v.storage_key, {
      method: 'DELETE',
      headers: { authorization: 'Bearer ' + env.STORAGE_SERVICE_TOKEN },
    });
    assert.equal(deleted.status, 204);
    // These databases belong exclusively to this test's disposable containers.
    await sql.query(
      'TRUNCATE documents.file_access_event, documents.document_grant, documents.resource_binding',
    );
    for (const collection of ['file_scan', 'file_version', 'file_asset'])
      await db.collection(collection).deleteMany({});
    const restore = join(root, 'restore'),
      recoveryEnv = join(root, 'documents.env');
    await writeFile(
      recoveryEnv,
      'POSTGRES_RUNTIME_URL=' + pgUrl + '\nMONGODB_RUNTIME_URL=' + mongoUrl + '\n',
    );
    await exec(
      process.execPath,
      [fileURLToPath(new URL('../dist/restore.js', import.meta.url)), snapshot, restore],
      {
        cwd: root,
        env: { ...process.env, ...env, RESTORE_DOCUMENTS: 'true', DOCUMENTS_RECOVERY_ENV: recoveryEnv },
        timeout: 30000,
      },
    );
    const restoredBytes = await readFile(join(restore, 'objects', 'obj-' + v.storage_key));
    const putBack = await fetch(storage + '/objects/' + v.storage_key, {
      method: 'PUT',
      headers: { authorization: 'Bearer ' + env.STORAGE_SERVICE_TOKEN },
      body: restoredBytes,
    });
    assert.equal(putBack.status, 200);
    assert.equal(await (await get(recipient)).text(), 'signed lease');
    await sql.query('UPDATE documents.document_grant SET revoked_at=now() WHERE grant_id=$1', [grant]);
    assert.equal((await get(recipient)).status, 403);
  },
);
