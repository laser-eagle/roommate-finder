import type { DatabaseSync } from 'node:sqlite';
import { setImmediate } from 'node:timers/promises';
import { StorageError, type ObjectStore } from '@roommate/storage';

export class Catalog {
  state: 'indexing' | 'ready' | 'unavailable' = 'indexing';
  private generation = 0;
  private stopping = false;
  constructor(private db: DatabaseSync) {
    db.exec(`CREATE TABLE IF NOT EXISTS object_catalog (key TEXT PRIMARY KEY, size INTEGER, sha256 TEXT,
      generation INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0)`);
    this.generation = Number(db.prepare('SELECT max(generation) AS n FROM object_catalog').get()?.n || 0);
  }
  wrap(store: ObjectStore): ObjectStore {
    return {
      get: key => store.get(key), stat: key => store.stat(key), keys: () => store.keys(),
      put: async (key, source) => {
        const info = await store.put(key, source);
        this.db.prepare('INSERT OR REPLACE INTO object_catalog VALUES (?,?,?,?,0)')
          .run(key, info.size, info.sha256, this.generation);
        return info;
      },
      delete: async key => {
        await store.delete(key);
        this.db.prepare('INSERT OR REPLACE INTO object_catalog VALUES (?,NULL,NULL,?,1)').run(key, this.generation);
      },
    };
  }
  stop() { this.stopping = true; }
  async backfill(store: ObjectStore) {
    const generation = ++this.generation;
    this.state = 'indexing';
    try {
      const unseen = this.db.prepare('SELECT generation FROM object_catalog WHERE key=?');
      const insert = this.db.prepare(`INSERT INTO object_catalog VALUES (?,?,?,?,0) ON CONFLICT(key) DO UPDATE SET
        size=excluded.size,sha256=excluded.sha256,generation=excluded.generation,deleted=0
        WHERE object_catalog.generation < excluded.generation`);
      let count = 0;
      for await (const key of store.keys()) {
        if (this.stopping) return;
        const old = unseen.get(key);
        if (old && old.generation === generation) continue;
        if (old && this.db.prepare('UPDATE object_catalog SET generation=? WHERE key=? AND deleted=0 AND size IS NOT NULL')
          .run(generation, key).changes) continue;
        try {
          const info = await store.stat(key);
          insert.run(key, info.size, info.sha256, generation);
        } catch (err) {
          if (!(err instanceof StorageError && err.status === 404)) throw err;
        }
        if (++count % 64 === 0) await setImmediate();
      }
      this.db.prepare('DELETE FROM object_catalog WHERE generation < ? OR deleted=1').run(generation);
      this.state = 'ready';
    } catch {
      this.state = 'unavailable';
    }
  }
  page(after: string, query: string) {
    const files = this.db.prepare(`SELECT key,size,sha256 FROM object_catalog WHERE key > ?
      AND deleted=0 AND instr(key,?)>0 ORDER BY key LIMIT 51`).all(after, query.toLowerCase());
    const more = files.length > 50;
    if (more) files.pop();
    return { files, next: more ? files[49].key : null, state: this.state };
  }
}
