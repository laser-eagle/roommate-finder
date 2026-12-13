import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { StorageError, matchesSecret } from '@roommate/storage';

export interface Device {
  id: string;
  slot: number;
  publicKey: string;
  role: 'garage' | 'adapter';
  capacity: number;
  zone: string;
  phase: 'enrolled' | 'active' | 'draining' | 'retired';
  nodeId: string | null;
  lastSeen: number;
  free: number;
  fault: string | null;
  credential: string;
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
interface Allocation { role: string; zone: string; capacity: number }
function validateAllocation({ role, zone, capacity }: Allocation) {
  if (!['garage', 'adapter'].includes(role) || typeof zone !== 'string' || !/^[a-z0-9-]{1,40}$/.test(zone) ||
    !Number.isSafeInteger(capacity) || capacity < 1)
    throw new StorageError(400, 'Specify role, zone and positive capacity in bytes');
}
export class Devices {
  readonly db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS invite (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL, role TEXT NOT NULL,
        zone TEXT NOT NULL, capacity INTEGER NOT NULL, device TEXT);
      CREATE TABLE IF NOT EXISTS device (slot INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL,
        publicKey TEXT UNIQUE NOT NULL, role TEXT NOT NULL, zone TEXT NOT NULL, capacity INTEGER NOT NULL,
        credential TEXT NOT NULL, phase TEXT NOT NULL DEFAULT 'enrolled', nodeId TEXT UNIQUE,
        lastSeen INTEGER NOT NULL DEFAULT 0, free INTEGER NOT NULL DEFAULT 0, fault TEXT);`);
  }
  list() {
    return this.db.prepare('SELECT * FROM device ORDER BY slot').all() as unknown as Device[];
  }
  find(id: string) {
    const row = this.db.prepare('SELECT * FROM device WHERE id=?').get(id) as unknown as Device | undefined;
    if (!row) throw new StorageError(404, 'Device missing');
    return row;
  }
  invite(role: string, zone: string, capacity: number) {
    validateAllocation({ role, zone, capacity });
    const token = randomBytes(32).toString('base64url');
    this.db
      .prepare('INSERT INTO invite VALUES (?,?,?,?,?,NULL)')
      .run(hash(token), Date.now() + 86400000, role, zone, capacity);
    return token;
  }
  enroll(invitation: string, publicKey: string, credential: string) {
    if (typeof invitation !== 'string') throw new StorageError(400, 'Invitation required');
    return this.register(publicKey, credential, invitation);
  }
  joinGarage(publicKey: string, credential: string, zone: string, capacity: number) {
    const allocation = { role: 'garage', zone, capacity };
    validateAllocation(allocation);
    return this.register(publicKey, credential, allocation);
  }
  private register(publicKey: string, credential: string, source: string | Allocation) {
    if (
      typeof publicKey !== 'string' ||
      typeof credential !== 'string' ||
      !/^[A-Za-z0-9+/]{43}=$/.test(publicKey) ||
      !/^[A-Za-z0-9_-]{43}$/.test(credential)
    )
      throw new StorageError(400, 'Invalid enrollment');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      let record: Allocation, assigned;
      if (typeof source === 'string') {
        const invite = this.db.prepare('SELECT * FROM invite WHERE digest=?').get(hash(source));
        if (!invite || Number(invite.expires) <= Date.now())
          throw new StorageError(403, 'Invitation invalid or expired');
        record = { role: String(invite.role), zone: String(invite.zone), capacity: Number(invite.capacity) };
        assigned = invite.device;
      } else record = source;
      let device: Device;
      const previous = this.db.prepare('SELECT id FROM device WHERE publicKey=?').get(publicKey);
      if (assigned || previous) {
        device = this.authenticate(String(assigned ?? previous!.id), credential);
        if (
          device.publicKey !== publicKey ||
          device.role !== record.role ||
          device.zone !== record.zone ||
          device.capacity !== record.capacity
        )
          throw new StorageError(403, 'Storage configuration does not match this device');
      } else {
        const id = randomUUID();
        this.db
          .prepare('INSERT INTO device(id,publicKey,credential,role,zone,capacity) VALUES (?,?,?,?,?,?)')
          .run(id, publicKey, hash(credential), record.role, record.zone, record.capacity);
        device = this.find(id);
        if (device.slot > 252) throw new StorageError(409, 'Storage subnet is full');
      }
      if (typeof source === 'string')
        this.db.prepare('UPDATE invite SET device=? WHERE digest=?').run(device.id, hash(source));
      this.db.exec('COMMIT');
      return device;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
  authenticate(id: string, token: string) {
    const d = this.find(id);
    if (!matchesSecret(hash(token), d.credential) || d.phase === 'retired')
      throw new StorageError(403, 'Device access denied');
    return d;
  }
  heartbeat(d: Device, free: number, fault: string | undefined, node: string | undefined) {
    if (
      !Number.isSafeInteger(free) ||
      free < 0 ||
      (fault !== undefined && (typeof fault !== 'string' || fault.length > 300)) ||
      (node !== undefined &&
        (d.role !== 'garage' || !/^[0-9a-f]{64}$/.test(node) || (d.nodeId && d.nodeId !== node)))
    )
      throw new StorageError(400, 'Invalid device report');
    this.db
      .prepare('UPDATE device SET lastSeen=?, free=?, fault=?, nodeId=coalesce(nodeId,?) WHERE id=?')
      .run(Date.now(), free, fault ?? null, node ?? null, d.id);
  }
  phase(id: string, phase: 'active' | 'retired' | 'draining') {
    const allowed =
      phase === 'active'
        ? ['enrolled', 'active']
        : phase === 'retired'
          ? ['draining']
          : ['active', 'enrolled', 'draining'];
    this.db
      .prepare('UPDATE device SET phase=? WHERE id=? AND phase IN (' + allowed.map(() => '?').join(',') + ')')
      .run(phase, id, ...allowed);
  }
  view(d: Device) {
    const { credential, ...view } = d;
    return { ...view, online: d.lastSeen > Date.now() - 90000 };
  }
}
