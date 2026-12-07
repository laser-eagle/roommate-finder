import { Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { existsSync, mkdirSync, realpathSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, resolve, relative, isAbsolute } from 'node:path';
import { Devices } from './devices.js';
import { StorageNetwork } from './network.js';
import { Garage } from './garage.js';
import { Recovery } from './recovery.js';
import { Profiles } from './profiles.js';
import { Catalog } from './catalog.js';
import { FileOperators } from './file-operators.js';
import { randomUUID } from 'node:crypto';
import {
  createStore,
  HttpStore,
  required,
  verifiedCopy,
  secret,
  StorageError,
  type ObjectStore,
} from '@roommate/storage';

@Injectable()
export class Coordinator implements OnModuleInit, OnApplicationShutdown {
  readonly env = process.env;
  readonly network = new StorageNetwork(this.env);
  readonly garage = new Garage(this.env);
  readonly db: Devices;
  readonly profiles: Profiles;
  readonly catalog: Catalog;
  readonly operators: FileOperators;
  private indexing?: Promise<void>;
  private panelJob?: Promise<unknown>;
  private readonly lease: DatabaseSync;
  readonly admin = secret(this.env, 'STORAGE_ADMIN_TOKEN');
  readonly token = secret(this.env, 'STORAGE_SERVICE_TOKEN');
  readonly garageJoinKey = this.env.STORAGE_GARAGE_JOIN_KEY ? secret(this.env, 'STORAGE_GARAGE_JOIN_KEY') : undefined;
  private timer?: NodeJS.Timeout;
  private jobs?: Promise<void>;
  private networkJob?: Promise<void>;
  private maintenance?: 'locked' | 'copying';
  private writers = 0;
  store: ObjectStore;
  constructor() {
    if (this.admin === this.token) throw new Error('Configure separate operator and service credentials');
    if (this.garageJoinKey && [this.admin, this.token, this.env.STORAGE_PANEL_TOKEN, this.env.STORAGE_PROFILE_KEY,
      this.env.STORAGE_GARAGE_RPC_SECRET, this.env.STORAGE_GARAGE_ADMIN_TOKEN].includes(this.garageJoinKey))
      throw new Error('Configure a separate Garage join key');
    const path = required(this.env, 'STORAGE_STATE');
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.lease = new DatabaseSync(path + '.lease');
    // An OS-backed SQLite lock is released automatically after a crash.
    this.lease.exec('BEGIN EXCLUSIVE');
    this.db = new Devices(path);
    this.db.db.exec('CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)');
    this.profiles = new Profiles(this.db.db, this.env);
    this.catalog = new Catalog(this.db.db);
    this.operators = new FileOperators(this.db.db);
    this.db.db.exec(`CREATE TABLE IF NOT EXISTS storage_job (id TEXT PRIMARY KEY, kind TEXT NOT NULL,
      source TEXT NOT NULL,destination TEXT NOT NULL,started INTEGER NOT NULL,finished INTEGER,
      status TEXT NOT NULL, detail TEXT, copied INTEGER NOT NULL DEFAULT 0);
      UPDATE storage_job SET status='interrupted',finished=unixepoch()*1000 WHERE status='running'`);
    this.store = this.catalog.wrap(this.backend(this.primary));
  }
  get primary() { return this.setting('primary') || 'STORAGE_'; }
  get nodeImageArchive() {
    const path = this.env.STORAGE_NODE_IMAGE_ARCHIVE || new URL('../agent/dist/roommate-garage-node.tar', import.meta.url);
    return statSync(path, { throwIfNoEntry: false })?.isFile() ? path : undefined;
  }
  get garageJoinEnabled() {
    return Boolean(this.garageJoinKey && this.env.STORAGE_WG_PUBLIC_KEY && this.env.STORAGE_WG_ENDPOINT &&
      this.env.STORAGE_PRIVATE_URL && this.env.STORAGE_GARAGE_RPC_SECRET && this.env.STORAGE_GARAGE_ADMIN_URL &&
      this.env.STORAGE_GARAGE_ADMIN_TOKEN);
  }
  get backupId() { return this.setting('vault') || (this.env.BACKUP_BACKEND ? 'BACKUP_' : undefined); }
  backupOnPrimaryVolume() {
    if (!this.backupId) return null;
    try {
      const primary = this.profiles.values(this.primary), vault = this.profiles.values(this.backupId);
      return primary.BACKEND === 'filesystem' && vault.BACKEND === 'filesystem'
        ? statSync(primary.ROOT).dev === statSync(vault.ROOT).dev : null;
    } catch { return null; }
  }
  setting(name: string) {
    return this.db.db.prepare('SELECT value FROM settings WHERE name=?').get(name)?.value as
      string | undefined;
  }
  private set(name: string, value: string) {
    this.db.db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run(name, value);
  }
  backend(id: string): ObjectStore { return this.connection(this.profiles.values(id)); }
  private connection(values: Record<string, string>): ObjectStore {
    if (values.BACKEND !== 'agent') return createStore(values, '');
    const id = required(values, 'DEVICE_ID');
    const d = this.db.find(id);
    if (d.role !== 'adapter' || ['retired','draining'].includes(d.phase))
      throw new StorageError(409, 'Selected adapter is unavailable');
    return new HttpStore('http://' + this.network.address(d) + ':3910', this.network.adapterToken(d));
  }
  async testStore(store: ObjectStore) {
    // Open a real listing, even for an empty destination, and release the iterator immediately.
    for await (const _key of store.keys()) break;
    return { ok: true };
  }
  saveProfile(body: Parameters<Profiles['save']>[0]) {
    return this.exclusive(async () => {
      const saved = await this.profiles.save(body, async values => { await this.testStore(this.connection(values)); });
      if (saved.id === this.primary) this.store = this.catalog.wrap(this.backend(saved.id));
      return saved;
    });
  }
  selectVault(id: string) {
    return this.exclusive(async () => {
      this.distinct(this.primary, id);
      const store = this.backend(id);
      if (this.profiles.vaults().includes(id)) await this.testStore(store);
      else for await (const _ of store.keys())
        throw new StorageError(409, 'Choose an empty destination for a new backup vault');
      this.profiles.remember(id);
      this.set('vault', id);
      return { id };
    });
  }
  async points() {
    return Promise.all(this.profiles.vaults().map(async id => {
      try { return { id, points: await new Recovery(this.backend(id), this.env).snapshots() }; }
      catch { return { id, points: [], unavailable: true }; }
    }));
  }
  async mutation<T>(method: string, operation: () => Promise<T>) {
    if (this.maintenance === 'locked' || (this.maintenance === 'copying' && method === 'DELETE'))
      throw new StorageError(503, 'Storage maintenance in progress, retry later');
    this.writers++;
    try {
      return await operation();
    } finally {
      this.writers--;
    }
  }
  private async exclusive<T>(operation: () => Promise<T>) {
    if (this.maintenance) throw new StorageError(409, 'Storage is busy, retry maintenance');
    this.maintenance = 'locked';
    try {
      while (this.writers) await new Promise((done) => setTimeout(done, 25));
      return await operation();
    } finally {
      this.maintenance = undefined;
    }
  }
  private distinct(a: string, b: string) {
    const configs = new Map([a,b].map(id => [id, this.profiles.values(id)]));
    const get = (p: string, k: string) => configs.get(p)![k] ?? '';
    const type = get(a, 'BACKEND');
    if (type !== get(b, 'BACKEND')) return;
    if (type === 'filesystem') {
      const root = (id: string) => existsSync(get(id,'ROOT')) ? realpathSync(get(id,'ROOT')) : resolve(get(id,'ROOT'));
      const left = root(a), right = root(b);
      const rel = relative(left, right);
      const rev = relative(right, left);
      if (
        [rel, rev].every(
          (s) =>
            isAbsolute(s) || s === '..' || s.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')),
        )
      )
        return;
    } else if (type === 's3') {
      const origin = (p: string) => get(p, 'ENDPOINT') ? new URL(get(p, 'ENDPOINT')).origin : '';
      if (get(a, 'BUCKET') !== get(b, 'BUCKET') || origin(a) !== origin(b)) return;
    } else if (type === 'agent' && get(a, 'DEVICE_ID') !== get(b, 'DEVICE_ID')) return;
    else if (type === 'http' && get(a, 'ENDPOINT') !== get(b, 'ENDPOINT')) return;
    throw new StorageError(409, 'Storage destinations must be independent');
  }
  async migrate(next = this.primary === 'NEXT_' ? 'STORAGE_' : 'NEXT_', job: string = randomUUID()) {
    return this.tracked(job, 'migrate', next, async () => {
      this.distinct(this.primary, next);
      for (const id of this.profiles.vaults()) this.distinct(next, id);
      const target = this.backend(next);
      const copied = new Set<string>();
      for await (const key of this.store.keys()) {
        await verifiedCopy(this.store, target, key);
        copied.add(key);
        this.progress(job, copied.size);
      }
      for await (const key of target.keys())
        if (!copied.has(key)) throw new Error('Destination contains an unrelated object');
      this.set('primary', next);
      this.store = this.catalog.wrap(target);
      return { objects: copied.size, primary: next };
    });
  }
  async backup(job: string = randomUUID()) {
    const vault = this.backupId;
    if (!vault) throw new StorageError(409, 'Select a backup destination');
    return this.tracked(job, 'backup', vault, async () => {
      this.distinct(this.primary, vault);
      const recovery = new Recovery(this.backend(vault), this.env);
      const key = await recovery.snapshot(this.store, () => {
        this.maintenance = 'copying';
      }, count => this.progress(job, count));
      this.set('lastBackup', key);
      if (this.setting('drillVault') !== vault || Date.now() - Number(this.setting('lastDrill') || 0) > 30 * 86400000) {
        await recovery.drill(key);
        this.set('lastDrill', String(Date.now()));
        this.set('drillVault', vault);
      }
      await recovery.prune();
      this.set('lastBackupTime', String(Date.now()));
      this.set('verifiedVault', vault);
      this.set('backupError', '');
      return key;
    });
  }
  recentJobs() {
    return this.db.db.prepare('SELECT * FROM storage_job ORDER BY started DESC,rowid DESC LIMIT 25').all();
  }
  private progress(id: string, copied: number) {
    this.db.db.prepare('UPDATE storage_job SET copied=? WHERE id=?').run(copied, id);
  }
  private async tracked<T extends string | { primary: string }>(id: string, kind: string, destination: string, work: () => Promise<T>) {
    if (this.maintenance) throw new StorageError(409, 'Storage maintenance is busy');
    this.db.db.prepare("INSERT INTO storage_job(id,kind,source,destination,started,status) VALUES (?,?,?,?,?,'running')")
      .run(id, kind, this.primary, destination, Date.now());
    const finish = (status: string, detail: string) => this.db.db.prepare(
      'UPDATE storage_job SET status=?,detail=?,finished=? WHERE id=?').run(status, detail, Date.now(), id);
    try {
      const result = await this.exclusive(work);
      finish('completed', typeof result === 'string' ? result : 'Verified migration');
      return result;
    } catch (err) {
      const message = err instanceof StorageError ? err.message : 'Operation failed. Check coordinator logs and destination access.';
      finish('failed', message);
      if (kind === 'backup') this.set('backupError', message);
      console.error('Storage maintenance failed', id, (err as Error).name);
      throw err;
    }
  }
  startJob(kind: string, source: string, destination: string, id: string = randomUUID()) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw new StorageError(400, 'Invalid request ID');
    const existing = this.db.db.prepare('SELECT kind,source,destination FROM storage_job WHERE id=?').get(id);
    if (existing) {
      if (existing.source === source && existing.destination === destination && existing.kind === kind) return { id };
      throw new StorageError(409, 'Request ID already used');
    }
    if (this.maintenance || this.panelJob) throw new StorageError(409, 'Storage maintenance is busy');
    if (source !== this.primary) throw new StorageError(409, 'Active backend changed. Refresh before continuing');
    if (kind !== 'backup' && kind !== 'migrate') throw new StorageError(400, 'Unknown job type');
    if (!destination || (kind === 'backup' && destination !== this.backupId))
      throw new StorageError(409, 'Check the selected destination');
    this.profiles.values(destination);
    this.panelJob = (kind === 'backup' ? this.backup(id) : this.migrate(destination, id))
      .catch(() => {})
      .finally(() => { this.panelJob = undefined; });
    return { id };
  }
  async reconcile() {
    if (this.networkJob) return this.networkJob;
    this.networkJob = this.updateDevices().finally(() => {
      this.networkJob = undefined;
    });
    return this.networkJob;
  }
  private async updateDevices() {
    const active = this.db.list().filter((d) => d.phase !== 'retired');
    const garageDevices = [];
    for (const d of active) {
      if (d.phase === 'draining' && (!d.nodeId || d.role === 'adapter')) {
        await this.network.configure(d, true);
        this.db.phase(d.id, 'retired');
      } else {
        await this.network.configure(d);
        if (d.role === 'garage') garageDevices.push(d);
        else if (d.lastSeen > Date.now() - 90000 && !d.fault) this.db.phase(d.id, 'active');
      }
    }
    if (garageDevices.length) await this.garage.reconcile(this.db, this.network, garageDevices);
  }
  retire(id: string) {
    const d = this.db.find(id);
    if (this.maintenance || [this.primary, ...this.profiles.vaults()].some(ref =>
      this.profiles.values(ref).DEVICE_ID === id))
      throw new StorageError(409, 'Device is in use by storage or recovery');
    if (d.phase !== 'retired') this.db.phase(id, 'draining');
  }
  onModuleInit() {
    const tick = () => {
      if (this.env.STORAGE_STANDALONE === 'true' && !this.indexing && this.catalog.state !== 'ready')
        this.indexing = this.catalog.backfill(this.store).finally(() => { this.indexing = undefined; });
      if (!this.networkJob)
        void this.reconcile().catch((err) => console.error('Device reconciliation:', err.message));
      if (
        !this.jobs &&
        this.backupId && !this.maintenance &&
        (this.setting('verifiedVault') !== this.backupId ||
          Date.now() - Number(this.setting('lastBackupTime') || 0) >= 86400000)
      )
        this.jobs = this.backup()
          .then(() => {})
          .catch((err) => {
            console.error('Scheduled backup failed:', err.name);
          })
          .finally(() => {
            this.jobs = undefined;
          });
    };
    this.timer = setInterval(tick, 20000);
    this.timer.unref();
    tick();
  }
  async onApplicationShutdown() {
    clearInterval(this.timer);
    this.catalog.stop();
    await Promise.allSettled([this.jobs, this.networkJob, this.panelJob, this.indexing]);
    this.db.db.close();
    this.lease.close();
  }
}
