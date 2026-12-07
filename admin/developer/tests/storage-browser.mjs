import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { chromium } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
test('manage a standalone coordinator through the developer storage panel', { timeout: 65000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'rf-storage-panel-'));
  const children = [];
  let browser;
  t.after(async () => {
    await browser?.close();
    for (const child of children.reverse()) if (child.exitCode === null && child.signalCode === null) {
      const ended = once(child, 'exit'); child.kill(); await ended;
    }
    await rm(root, { recursive: true, force: true });
  });
  function launch(exe, args, env) {
    const child = spawn(exe, args, { cwd: repo, env: { ...process.env, ...env }, windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'] }); children.push(child);
    return createInterface({ input: child.stdout });
  }
  const live = join(root, 'objects'), target = join(root, 'target'), first = join(root, 'vault'), second = join(root, 'vault2');
  const bad = join(root, 'incompatible');
  for (const dir of [live,target,first,second,bad]) await mkdir(dir);
  for (let i = 0; i < 105; i++) await writeFile(join(live, 'obj-key' + String(i).padStart(3,'0')), 'file ' + i);
  await writeFile(join(bad, 'obj-unrelated'), 'existing');
  const env = { PORT: '0', HOST: '127.0.0.1', STORAGE_STATE: join(root, 'registry.db'), STORAGE_BACKEND: 'filesystem',
    STORAGE_ROOT: live, STORAGE_STANDALONE: 'true', STORAGE_ADMIN_TOKEN: randomBytes(32).toString('hex'),
    STORAGE_PANEL_TOKEN: randomBytes(32).toString('hex'),
    STORAGE_SERVICE_TOKEN: randomBytes(32).toString('hex'), STORAGE_PROFILE_KEY: randomBytes(32).toString('hex'),
    STORAGE_APPROVED_DESTINATIONS: JSON.stringify([target,second,bad].map(ROOT => ({ BACKEND: 'filesystem',ROOT }))),
    BACKUP_BACKEND: 'filesystem', BACKUP_ROOT: first };
  const out = launch(process.execPath, ['services/storage/dist/main.js'], env);
  let upstream;
  for await (const line of out) {
    upstream = line.match(/storage listening at (http:\/\/[^\s\x1b]+)/)?.[1];
    if (upstream) break;
  }
  assert.ok(upstream);
  const win = process.platform === 'win32';
  const python = execFileSync(win ? 'python -c "import sys; print(sys.executable)"' : 'python3',
    win ? [] : ['-c','import sys; print(sys.executable)'], { shell: win, encoding: 'utf8', windowsHide: true }).trim();
  const panel = launch(python, ['-u','-c', "import sys; sys.path.insert(0,'admin/developer'); import server; " +
    "http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler); print(http.server_port); http.serve_forever()"],
    { STORAGE_PANEL_URL: upstream, STORAGE_ADMIN_TOKEN: env.STORAGE_ADMIN_TOKEN, STORAGE_PANEL_TOKEN: env.STORAGE_PANEL_TOKEN });
  const [port] = await once(panel,'line', { signal: AbortSignal.timeout(5000) });
  const url = 'http://127.0.0.1:' + port;
  browser = await chromium.launch({ channel: process.env.PANEL_BROWSER_CHANNEL || undefined });
  const page = await browser.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const api = async path => (await fetch(url + '/api/storage/' + path)).json();
  await page.goto(url);
  await page.getByRole('link', {name:'Storage',exact:true}).click();
  await page.getByText('Configured primary', {exact:true}).first().waitFor();
  await page.getByRole('link',{name:'Devices',exact:true}).click();
  await page.getByRole('heading',{name:'Connect a Garage node with Docker'}).waitFor();
  const composeDownload = page.waitForEvent('download');
  await page.getByRole('link',{name:'Download Compose file'}).click();
  assert.equal(await readFile(await (await composeDownload).path(),'utf8'),
    await readFile(join(repo,'services/storage/agent/compose.yaml'),'utf8'));
  await page.getByText('Native agent or storage adapter',{exact:true}).click();
  await page.getByLabel('Zone',{exact:true}).fill('office-a');
  await page.getByLabel('Allocation (GiB)').fill('1');
  await page.getByRole('button',{name:'Create invitation'}).click();
  await page.locator('#invitation:visible').waitFor();
  assert.equal((await page.locator('#invitation').inputValue()).length,43);

  await page.getByRole('link',{name:'Files',exact:true}).click();
  await page.getByLabel('Local operator code').waitFor();
  assert.equal((await fetch(url + '/api/storage/files/key000')).status, 403);
  const code = execFileSync(process.execPath,[resolve(repo,'services/storage/dist/operator-grant.js'),'grant','local:tester'],
    { cwd:root,env:{...process.env,...env},encoding:'utf8',windowsHide:true }).trim();
  await page.getByLabel('Local operator code').fill(code);
  await page.getByRole('button',{name:'Unlock files'}).click();
  await page.getByRole('cell',{name:'key000',exact:true}).waitFor();
  await page.getByRole('button',{name:'Next page'}).click();
  await page.getByRole('cell',{name:'key050',exact:true}).waitFor();
  await page.getByLabel('Find a file').fill('099');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('link',{name:'Download',exact:true}).click();
  assert.equal(await readFile(await (await downloaded).path(),'utf8'),'file 99');

  await page.getByRole('link',{name:'Backends',exact:true}).click();
  async function profile(name, path) {
    await page.getByText('Add or edit a connection',{exact:true}).click();
    await page.getByLabel('Connection name').fill(name);
    await page.getByLabel('Directory on coordinator').fill(path);
    await page.getByRole('button',{name:'Test and save'}).click();
    await page.getByRole('cell',{name,exact:true}).waitFor();
    return page.getByRole('row').filter({has:page.getByRole('cell',{name,exact:true})});
  }
  const invalid = await profile('Incompatible',bad);
  await invalid.getByRole('button',{name:'Migrate here'}).click();
  await page.waitForFunction(() => location.hash === '#backups');
  async function waitJob(kind, status, destination) {
    for (let i = 0; i < 80; i++) {
      if ((await api('jobs')).find(j => j.kind === kind && j.status === status && (!destination || j.destination === destination))) return;
      await new Promise(done=>setTimeout(done,100));
    }
    assert.fail(kind + ' did not reach ' + status);
  }
  await waitJob('migrate','failed'); assert.equal((await api('profiles')).primary,'STORAGE_');
  await page.getByRole('link',{name:'Backends',exact:true}).click();
  const replacement = await profile('Replacement',target);
  await replacement.getByRole('button',{name:'Migrate here'}).click();
  await page.waitForFunction(() => location.hash === '#backups');
  await page.reload(); await waitJob('migrate','completed');
  assert.equal(await readFile(join(target,'obj-key099'),'utf8'),'file 99');
  const originalPoints = await api('points');
  assert.ok(originalPoints[0].points.length);
  await page.getByRole('link',{name:'Backends',exact:true}).click();
  const newVault = await profile('Second vault',second);
  await newVault.getByRole('button',{name:'Use for backups'}).click();
  await page.getByRole('row').filter({hasText:'Second vault'}).getByText('Backup destination').waitFor();
  await page.getByRole('link',{name:'Backups',exact:true}).click();
  await page.getByRole('button',{name:'Run backup'}).click();
  const activeVault = (await api('profiles')).backup;
  await waitJob('backup','completed',activeVault);
  const points = await api('points'), newPoint = points.find(v => v.id === activeVault);
  assert.match(newPoint.points[0], /^snap-\d{13}-[a-f0-9-]{36}$/);
  const restoreCommand = resolve(repo,'services/storage/dist/restore.js');
  const restoreEnv = { cwd:root,env:{...process.env,...env},encoding:'utf8',windowsHide:true };
  assert.ok(execFileSync(process.execPath,[restoreCommand,'--vault','BACKUP_','list'],restoreEnv)
    .includes(originalPoints[0].points[0]));
  execFileSync(process.execPath,[restoreCommand,'--vault',newPoint.id,newPoint.points[0],join(root,'restored')],restoreEnv);
  assert.equal(await readFile(join(root,'restored','objects','obj-key099'),'utf8'),'file 99');
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  const db = new DatabaseSync(env.STORAGE_STATE,{ readOnly:true });
  try {
    assert.ok(db.prepare("SELECT 1 FROM file_audit WHERE actor='local:tester' AND outcome='completed'").get());
  } finally { db.close(); }
  assert.deepEqual(errors,[]);
});
