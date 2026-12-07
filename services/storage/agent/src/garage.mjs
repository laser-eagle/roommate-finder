import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { exec, save, dir, volume } from './host.mjs';
import { isIPv4 } from 'node:net';

export function garageConfig(p, root, bindAddress) {
  if (!isIPv4(p.address) || !/^[a-f0-9]{64}$/.test(p.garageSecret) || ![1, 2, 3].includes(p.replicas))
    throw new Error('Invalid Garage cluster configuration');
  return [
    'metadata_dir = ' + JSON.stringify(root + '/meta'),
    'data_dir = ' + JSON.stringify(root + '/data'),
    'db_engine = "lmdb"',
    'replication_factor = ' + p.replicas,
    'consistency_mode = "consistent"',
    'data_fsync = true',
    'metadata_fsync = true',
    'rpc_bind_addr = "' + bindAddress + ':3901"',
    'rpc_public_addr = "' + p.address + ':3901"',
    'rpc_secret = "' + p.garageSecret + '"',
    '[s3_api]',
    's3_region = "garage"',
    'api_bind_addr = "127.0.0.1:3900"',
    '',
  ].join('\n');
}

export function garageNodeId(output) {
  const id = output.match(/\b([a-f0-9]{64})\b/)?.[1];
  if (!id) throw new Error('Garage did not report a node ID');
  return id;
}

export class GarageProcess {
  constructor(profile) {
    this.profile = profile;
    this.name = 'rf-storage-' + profile.id;
  }
  async command(args) {
    return (await exec('docker', args, { timeout: 30000, windowsHide: true })).stdout.trim();
  }
  async start() {
    const p = this.profile;
    const data = join(volume(), 'garage');
    await mkdir(data, { recursive: true, mode: 0o700 });
    let running;
    try {
      running = await this.command(['inspect', '--format', '{{.State.Running}}', this.name]);
    } catch (err) {
      if (!/no such (object|container)/i.test(err.stderr ?? '')) throw err;
    }
    if (!running) {
      await save('garage.toml', garageConfig(p, '/storage', '0.0.0.0'));
      await this.command([
        'run',
        '-d',
        '--name',
        this.name,
        '--publish',
        p.address + ':3901:3901',
        '--mount',
        'type=bind,source=' + data + ',target=/storage',
        '--mount',
        'type=bind,source=' + join(dir(), 'garage.toml') + ',target=/etc/garage.toml,readonly',
        'dxflrs/garage:v2.6.0',
        '/garage',
        'server',
      ]);
    } else if (running === 'false') await this.command(['start', this.name]);
    const output = await this.command(['exec', this.name, '/garage', 'node', 'id', '-q']);
    return garageNodeId(output);
  }
  async stop() {
    try {
      await this.command(['stop', this.name]);
    } catch (err) {
      if (!/no such (object|container)/i.test(err.stderr ?? '')) throw err;
    }
  }
}
