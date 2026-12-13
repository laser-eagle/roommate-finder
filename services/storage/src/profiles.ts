import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { realpathSync, statSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { StorageError } from '@roommate/storage';

const envIds = ['STORAGE_', 'NEXT_', 'BACKUP_'];
const fields = ['BACKEND', 'ROOT', 'BUCKET', 'REGION', 'ENDPOINT', 'PREFIX', 'DEVICE_ID'] as const;
const credentials = ['ACCESS_KEY_ID', 'SECRET_ACCESS_KEY', 'SESSION_TOKEN'] as const;
type Values = Record<string, string>;
const invalid = (message: string) => new StorageError(400, message);

// An operator may select only physical destinations approved on this host.
// S3 entries bind endpoint, bucket, region and prefix together, including AWS regional endpoints.
function physical(values: Values): Values {
  switch (values.BACKEND) {
    case 'filesystem': {
      if (!isAbsolute(values.ROOT || '')) throw invalid('Choose an absolute storage directory');
      return { BACKEND: 'filesystem', ROOT: resolve(values.ROOT) };
    }
    case 's3': {
      if (!values.BUCKET || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(values.BUCKET))
        throw invalid('Specify a valid S3 bucket');
      let endpoint = '';
      if (values.ENDPOINT) {
        const url = new URL(values.ENDPOINT);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
            url.pathname !== '/' || url.search || url.hash) throw invalid('Specify an S3 origin');
        endpoint = url.origin;
      }
      return { BACKEND: 's3', BUCKET: values.BUCKET, REGION: values.REGION || 'us-east-1',
        ...(endpoint && { ENDPOINT: endpoint }), PREFIX: values.PREFIX || 'objects/' };
    }
    case 'agent':
      if (!/^[a-f0-9-]{36}$/.test(values.DEVICE_ID || '')) throw invalid('Select an enrolled adapter');
      return { BACKEND: 'agent', DEVICE_ID: values.DEVICE_ID };
    default: throw invalid('Unsupported storage backend');
  }
}

export class Profiles {
  constructor(readonly db: DatabaseSync, readonly env: NodeJS.ProcessEnv) {
    db.exec(`CREATE TABLE IF NOT EXISTS storage_profile (id TEXT PRIMARY KEY, name TEXT NOT NULL,
      config TEXT NOT NULL, secrets TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS backup_vault (id TEXT PRIMARY KEY);`);
    if (env.BACKUP_BACKEND) this.remember('BACKUP_');
  }
  remember(id: string) {
    this.db.prepare('INSERT OR IGNORE INTO backup_vault VALUES (?)').run(id);
  }
  vaults() {
    return this.db.prepare('SELECT id FROM backup_vault ORDER BY id').all().map(r => String(r.id));
  }
  private key() {
    const key = this.env.STORAGE_PROFILE_KEY || '';
    if (!/^[a-f0-9]{64}$/i.test(key)) throw new StorageError(503, 'Configure a 32-byte hex STORAGE_PROFILE_KEY');
    return Buffer.from(key, 'hex');
  }
  private seal(id: string, values: Values) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    cipher.setAAD(Buffer.from(id));
    const bytes = Buffer.concat([cipher.update(JSON.stringify(values)), cipher.final()]);
    return [iv, cipher.getAuthTag(), bytes].map(x => x.toString('base64')).join('.');
  }
  private row(id: string) {
    const row = this.db.prepare('SELECT * FROM storage_profile WHERE id=?').get(id);
    if (!row) throw new StorageError(404, 'Storage profile missing');
    return row;
  }
  values(id: string): Values {
    if (envIds.includes(id)) {
      if (!this.env[id + 'BACKEND']) throw invalid('Storage destination is not configured');
      return Object.fromEntries([...fields, ...credentials, 'TOKEN'].flatMap(k =>
        this.env[id + k] ? [[k, this.env[id + k]!]] : []));
    }
    const row = this.row(id);
    const [iv, tag, bytes] = String(row.secrets).split('.').map(s => Buffer.from(s, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', this.key(), iv);
    decipher.setAAD(Buffer.from(id));
    decipher.setAuthTag(tag);
    return { ...JSON.parse(String(row.config)), ...JSON.parse(Buffer.concat([decipher.update(bytes), decipher.final()]).toString()) };
  }
  list() {
    const labels = ['Configured primary', 'Configured migration target', 'Configured backup'];
    return [...envIds.flatMap((id, i) => this.env[id + 'BACKEND'] ? [{ id, name: labels[i],
      config: { BACKEND: this.env[id + 'BACKEND'] }, managed: false }] : []),
      ...this.db.prepare('SELECT id,name,config FROM storage_profile ORDER BY name,id').all()
        .map(r => ({ id: String(r.id), name: String(r.name), config: JSON.parse(String(r.config)), managed: true }))];
  }
  approved() {
    const destinations = JSON.parse(this.env.STORAGE_APPROVED_DESTINATIONS || '[]') as Values[];
    return destinations.map(v => physical(v));
  }
  async save(body: { id?: string; name: string; config: Values; resetCredentials?: boolean }, test: (v: Values) => Promise<void>) {
    if (!body || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 80 ||
        !body.config || typeof body.config !== 'object' || Array.isArray(body.config) ||
        Object.values(body.config).some(v => typeof v !== 'string' || v.length > 4096))
      throw invalid('Specify a name and connection fields');
    const id = body.id ?? randomUUID();
    const old = body.id ? this.row(body.id) : undefined;
    const config = physical(body.config);
    if (!this.approved().some(v => JSON.stringify(v) === JSON.stringify(config)))
      throw new StorageError(403, 'Destination is outside the approved storage locations');
    if (config.BACKEND === 'filesystem') {
      if (!statSync(config.ROOT, { throwIfNoEntry: false })?.isDirectory()) throw invalid('Storage directory is unavailable');
      config.ROOT = realpathSync(config.ROOT);
    }
    if (old && String(old.config) !== JSON.stringify(config))
      throw invalid('Create a new profile to change its physical destination');
    const previous = old && !body.resetCredentials ? this.values(id) : {};
    const secrets: Values = {};
    if (config.BACKEND === 's3') for (const key of credentials) {
      const value = body.config[key] ?? previous[key];
      if (value) secrets[key] = value;
    }
    if (Boolean(secrets.ACCESS_KEY_ID) !== Boolean(secrets.SECRET_ACCESS_KEY) ||
        (secrets.SESSION_TOKEN && !secrets.ACCESS_KEY_ID)) throw invalid('Supply the access key and secret together');
    const sealed = this.seal(id, secrets);
    await test({ ...config, ...secrets });
    this.db.prepare(`INSERT INTO storage_profile VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      name=excluded.name,secrets=excluded.secrets`).run(id, body.name.trim(), JSON.stringify(config), sealed);
    return { id };
  }
}
