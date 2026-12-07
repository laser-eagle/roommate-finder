import { required, secret } from '@roommate/storage';
import type { Devices, Device } from './devices.js';
import type { StorageNetwork } from './network.js';

interface Node {
  id: string;
  addr: string;
  isUp: boolean;
  draining: boolean;
  role?: { capacity: number; zone: string };
}
interface Change {
  id: string;
  zone?: string;
  capacity?: number;
  tags?: string[];
  remove?: boolean;
}
export class Garage {
  constructor(private env: NodeJS.ProcessEnv) {}
  private async api<T>(name: string, body?: unknown): Promise<T> {
    const res = await fetch(new URL('/v2/' + name, required(this.env, 'STORAGE_GARAGE_ADMIN_URL')), {
      method: body === undefined ? 'GET' : 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        authorization: 'Bearer ' + secret(this.env, 'STORAGE_GARAGE_ADMIN_TOKEN'),
        'content-type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error('Garage ' + name + ' failed (' + res.status + ')');
    return res.json() as Promise<T>;
  }
  health() {
    return this.api<{ status: string }>('GetClusterHealth');
  }
  async reconcile(devices: Devices, network: StorageNetwork, all: Device[]) {
    const { nodes } = await this.api<{ nodes: Node[] }>('GetClusterStatus');
    const layout = await this.api<{
      version: number;
      stagedRoleChanges: Change[];
      stagedParameters?: unknown;
    }>('GetClusterLayout');
    const changes: Change[] = [];
    for (const d of all) {
      if (!d.nodeId) continue;
      const node = nodes.find((n) => n.id === d.nodeId);
      if (d.phase === 'draining') {
        if (node?.role) changes.push({ id: d.nodeId, remove: true });
        else if (!node?.draining && (await this.health()).status === 'healthy') {
          await network.configure(d, true);
          devices.phase(d.id, 'retired');
        }
        continue;
      }
      if (d.fault || d.lastSeen < Date.now() - 90000) continue;
      const addr = network.address(d) + ':3901';
      if (!node?.isUp || node.addr !== addr) {
        await this.api('ConnectClusterNodes', [d.nodeId + '@' + addr]);
        continue;
      }
      if (node.role?.capacity !== d.capacity || node.role?.zone !== d.zone)
        changes.push({ id: d.nodeId, zone: d.zone, capacity: d.capacity, tags: ['roommate-storage'] });
      else devices.phase(d.id, 'active');
    }
    if (!changes.length) return;
    // Resume our staged changes after a crash, without committing another operator's changes.
    if (
      layout.stagedParameters ||
      layout.stagedRoleChanges.some(
        (s) =>
          !changes.some(
            (c) =>
              s.id === c.id &&
              s.remove === c.remove &&
              s.capacity === c.capacity &&
              s.zone === c.zone &&
              JSON.stringify(s.tags) === JSON.stringify(c.tags),
          ),
      )
    )
      throw new Error('Garage has unrelated staged layout changes');
    await this.api('UpdateClusterLayout', { roles: changes });
    await this.api('ApplyClusterLayout', { version: layout.version + 1 });
  }
}
