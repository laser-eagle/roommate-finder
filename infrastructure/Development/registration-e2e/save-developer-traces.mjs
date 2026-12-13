import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function saveDeveloperTraces(directory, groups) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, 'registration.sqlite'), { timeout: 5000 });
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('CREATE TABLE IF NOT EXISTS traces (id TEXT UNIQUE NOT NULL, events BLOB NOT NULL)');
    const insert = db.prepare('INSERT OR IGNORE INTO traces (id, events) VALUES (?, ?)');
    for (const [id, events] of groups) insert.run(id, Buffer.from(JSON.stringify(events)));
    db.exec('DELETE FROM traces WHERE rowid IN (SELECT rowid FROM traces ORDER BY rowid DESC LIMIT -1 OFFSET 256)');
    db.exec('COMMIT');
  } finally {
    db.close();
  }
}
