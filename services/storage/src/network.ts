import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHmac } from 'node:crypto';
import { required, secret } from '@roommate/storage';
import type { Device } from './devices.js';

const exec = promisify(execFile);
export class StorageNetwork {
  constructor(readonly env: NodeJS.ProcessEnv) {}
  address(d: Device) {
    return this.subnet() + '.' + (d.slot + 1);
  }
  private subnet() {
    const prefix = this.env.STORAGE_WG_SUBNET ?? '10.78.0';
    if (!/^10\.(?:\d{1,3})\.(?:\d{1,3})$/.test(prefix) || prefix.split('.').some((n) => +n > 255))
      throw new Error('Use a dedicated private 10.x.y.0/24 storage subnet');
    return prefix;
  }
  adapterToken(d: Device) {
    return createHmac('sha256', secret(this.env, 'STORAGE_ADMIN_TOKEN'))
      .update('adapter/' + d.id)
      .digest('base64url');
  }
  profile(d: Device) {
    return {
      id: d.id,
      role: d.role,
      address: this.address(d),
      subnet: this.subnet() + '.0/24',
      hubKey: required(this.env, 'STORAGE_WG_PUBLIC_KEY'),
      hubEndpoint: required(this.env, 'STORAGE_WG_ENDPOINT'),
      coordinator: required(this.env, 'STORAGE_PRIVATE_URL'),
      capacity: d.capacity,
      zone: d.zone,
      adapterToken: d.role === 'adapter' ? this.adapterToken(d) : undefined,
      garageSecret: d.role === 'garage' ? required(this.env, 'STORAGE_GARAGE_RPC_SECRET') : undefined,
      replicas: Number(this.env.STORAGE_REPLICAS ?? 3),
    };
  }
  async configure(d: Device, remove = false) {
    const iface = this.env.STORAGE_WG_INTERFACE ?? 'rf-storage';
    const args = remove ? ['remove'] : ['allowed-ips', this.address(d) + '/32'];
    const command = ['set', iface, 'peer', d.publicKey, ...args];
    const hub = this.env.STORAGE_DEV_HUB_CONTAINER;
    await exec(hub ? 'docker' : 'wg', hub ? ['exec', hub, 'wg', ...command] : command,
      { timeout: 5000, windowsHide: true });
  }
}
