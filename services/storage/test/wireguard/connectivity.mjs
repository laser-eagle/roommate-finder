import test from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { access } from 'node:fs/promises';
import { docker, until, startHub } from './hub.mjs';

test(
  'an installed adapter enrolls by HTTPS and serves objects across WireGuard after a device restart',
  { timeout: 270000 },
  async (t) => {
    const { name, inHub, root, repo, containers, control } = await startHub(t);
    const device = name + '-device';
    const agent = resolve(process.env.STORAGE_TEST_AGENT_BUNDLE || join(repo, '.temp/storage-agent-release'));
    await access(join(agent, 'src/main.mjs'));
    const { invitation } = await until(() =>
      control('invitations', { role: 'adapter', zone: 'office', capacity: 1024000 }),
    );
    await docker(
      'create',
      '--name',
      device,
      '--network',
      name,
      '--cap-add',
      'NET_ADMIN',
      '-e',
      'NODE_EXTRA_CA_CERTS=/tmp/ca.crt',
      '-e',
      'STORAGE_AGENT_STATE=/agent-state',
      '-e',
      'STORAGE_AGENT_VOLUME=/volume',
      '-e',
      'STORAGE_INVITATION=' + invitation,
      '-e',
      'STORAGE_ENROLL_URL=https://hub:8443',
      'rf-storage-wg-test',
      'sh',
      '-ec',
      'mkdir -p /volume; node src/main.mjs enroll; exec node src/main.mjs',
    );
    containers.push(device);
    await docker('cp', agent + '/.', device + ':/app');
    await docker('cp', join(root, 'ca.crt'), device + ':/tmp/ca.crt');
    await docker('start', device);
    const active = async () => {
      const d = (await control('status')).devices[0];
      assert.equal(d?.phase, 'active');
      assert.equal(d.online, true);
      assert.equal(d.fault, null);
      return d;
    };
    try {
      const d = await until(active);
      const script = `const {HttpStore}=await import('@roommate/storage');const {createHmac}=await import('node:crypto');
      const key=createHmac('sha256',process.env.STORAGE_ADMIN_TOKEN).update('adapter/'+process.argv[1]).digest('base64url');
      const api=new HttpStore('http://10.78.0.2:3910',key);`;
      await inHub(
        'node',
        '--input-type=module',
        '-e',
        script + "await api.put('example',(await import('node:stream')).Readable.from(['wireguard bytes']));",
        d.id,
      );
      await docker('stop', device);
      await until(async () => assert.equal((await control('status')).devices[0].online, false), 105000);
      await docker('start', device);
      await until(async () =>
        assert.equal(
          await inHub(
            'node',
            '--input-type=module',
            '-e',
            script +
              "console.log(await (await import('node:stream/consumers')).text(await api.get('example')));",
            d.id,
          ),
          'wireguard bytes',
        ),
      );
      assert.equal((await control('status')).devices.length, 1);
      assert.equal((await until(active)).id, d.id);
      assert.match(await inHub('wg', 'show', 'rf-storage', 'latest-handshakes'), /\s[1-9][0-9]+$/);
    } catch (err) {
      console.error(await docker('logs', device));
      throw err;
    }
  },
);
