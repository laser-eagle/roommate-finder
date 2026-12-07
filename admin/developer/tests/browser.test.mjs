import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { checkGraphMap } from './graph-map.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const windows = process.platform === 'win32';

test('developer panel navigation, trace lookup, live ownership map, and narrow layout', { timeout: 40000 }, async t => {
  await mkdir(join(root, '.temp'), { recursive: true });
  const directory = await mkdtemp(join(root, '.temp', 'developer-panel-'));
  t.after(() => {
    assert.ok(directory.startsWith(join(root, '.temp', 'developer-panel-')));
    return rm(directory, { recursive: true, force: true });
  });
  await mkdir(join(directory, 'logs'));
  const identity = 'a'.repeat(32);
  await writeFile(join(directory, 'logs', 'gateway-out.log'), JSON.stringify({
    traceId: identity, service: 'gateway', event: 'http.request.completed',
    timestamp: new Date().toISOString(), method: 'POST', route: '/registration',
    status: 200, durationMs: 17, outcome: 'completed',
  }) + '\n');
  const python = execFileSync(windows ? 'python -c "import sys; print(sys.executable)"' : 'python3',
    windows ? [] : ['-c', 'import sys; print(sys.executable)'],
    { shell: windows, encoding: 'utf8', timeout: 10000, windowsHide: true }).trim();
  const child = spawn(python, ['-u', '-c',
    "import sys; sys.path.insert(0, 'admin/developer'); import server; " +
    "http = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler); " +
    "print(http.server_port, flush=True); http.serve_forever()"],
  { cwd: root, env: { ...process.env, PM2_HOME: directory }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  });
  const lines = createInterface({ input: child.stdout });
  const [port] = await once(lines, 'line', { signal: AbortSignal.timeout(10000) });
  lines.close();
  const browser = await chromium.launch({ channel: process.env.PANEL_BROWSER_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const origin = `http://127.0.0.1:${port}`;
  await page.goto(origin);
  await page.getByRole('cell', { name: 'Mailpit inbox', exact: true }).waitFor();
  assert.match(await page.title(), /Developer/);
  assert.equal(await page.locator('.brand-divider').textContent(), 'Developer');
  assert.equal(await page.getByRole('navigation', { name: 'Environment', exact: true }).count(), 0);
  await page.screenshot({ path: join(root, '.temp', 'developer-panel-desktop.png'), fullPage: true });
  await page.getByRole('link', { name: 'Request traces', exact: true }).click();
  await page.getByRole('row').filter({ hasText: identity })
    .getByRole('link', { name: 'POST /registration', exact: true }).click();
  await page.locator('#trace-events').getByText('gateway', { exact: true }).waitFor();
  assert.match(await page.title(), /Request traces · Developer/);
  assert.equal(await page.locator('#timeline-id').textContent(), identity);
  assert.match(await page.locator('#trace-status').textContent(), /1 events/);
  await page.getByRole('link', { name: 'Recent requests', exact: true }).click();
  await page.getByLabel('Find a request by trace ID').fill(identity.toUpperCase());
  await page.getByRole('button', { name: 'Find trace', exact: true }).click();
  await page.locator('#trace-events li').waitFor();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await page.locator('#trace-events li').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: join(root, '.temp', 'developer-panel-mobile.png'), fullPage: true });
  await page.goto(origin + '/admin/traces#invalid');
  await page.getByText('Enter a 32-character hexadecimal trace ID.', { exact: true }).waitFor();
  await page.goto(origin + '/admin/traces#' + 'f'.repeat(32));
  await page.getByText('This trace ID was not found in the recent log window.', { exact: true }).waitFor();
  await checkGraphMap(page);
  assert.deepEqual(errors, []);
});
