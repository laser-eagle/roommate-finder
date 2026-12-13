import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

async function waitForPhase(panel, id, phase) {
  const deadline = Date.now() + 110000;
  let last;
  do {
    last = await panel.evaluate(async id =>
      (await (await fetch('/api/storage/status')).json()).devices.find(d => d.id === id), id);
    if (last?.phase === phase && (phase !== 'active' || (last.online && last.nodeId && !last.fault))) return;
    await delay(1000);
  } while (Date.now() < deadline);
  assert.fail('Expected ' + phase + ', observed ' + last?.phase + ' with fault ' + last?.fault);
}

// Opt-in smoke test of a running "pnpm dev" deployment. The registry retains its retired test device.
test('the local Devices panel supplies a working Compose file, URL and join key', { timeout: 240000 }, async () => {
  const browser = await chromium.launch({ channel: process.env.PANEL_BROWSER_CHANNEL || undefined });
  const root = await mkdtemp(join(tmpdir(), 'roommate-dev-node-'));
  const name = 'storage-check-' + randomUUID().slice(0, 8);
  const compose = async (...args) => (await promisify(execFile)('docker',
    ['compose', '-p', name, '--project-directory', root, '-f', join(root, 'compose.yaml'), ...args],
    { timeout: 45000, windowsHide: true })).stdout.trim();
  const panel = await browser.newPage();
  let id, started = false, removeVolumes = false;
  try {
    await panel.goto('https://admin.roommatefinder.local/admin/storage#devices');
    await panel.getByRole('button', { name: 'Show join key' }).click();
    await panel.getByLabel('Garage join key', { exact: true }).waitFor();
    const url = await panel.getByLabel('Coordinator URL', { exact: true }).inputValue();
    const key = await panel.getByLabel('Garage join key', { exact: true }).inputValue();
    assert.equal(url, 'https://storage-hub:8443');
    assert.ok(key.length >= 32);
    const download = panel.waitForEvent('download');
    await panel.getByRole('link', { name: 'Download Compose file' }).click();
    await (await download).saveAs(join(root, 'compose.yaml'));
    await writeFile(join(root, '.env'), 'STORAGE_DASHBOARD_PORT=0\n');
    await compose('up', '-d');
    started = true;
    const node = await browser.newPage();
    await node.goto('http://' + await compose('port', 'garage', '3911'));
    await node.getByLabel('Coordinator URL').fill(url);
    await node.getByLabel('Garage join key').fill(key);
    await node.getByLabel('Failure zone').fill(name);
    await node.getByLabel('Allocation (GiB)').fill('1');
    await node.getByRole('button', { name: 'Connect node' }).click();
    await node.getByRole('heading', { name: 'Node status' }).waitFor();
    id = await node.locator('#id').textContent();
    await waitForPhase(panel, id, 'active');
  } finally {
    try {
      if (started) {
        const found = await panel.evaluate(async zone =>
          (await (await fetch('/api/storage/status')).json()).devices.find(d => d.zone === zone)?.id, name);
        if (found) {
          const code = await panel.evaluate(async id => (await fetch('/api/storage/devices/' + id + '/retire', {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'RoommateAdmin' }, body: '{}',
          })).status, found);
          assert.ok(code >= 200 && code < 300);
          await waitForPhase(panel, found, 'retired');
        }
        await compose('down', '--volumes');
        removeVolumes = true;
      }
    } finally {
      await browser.close();
      if (!started || removeVolumes) await rm(root, { recursive: true, force: true });
      else console.error('The test node is still available for draining in', root);
    }
  }
});
