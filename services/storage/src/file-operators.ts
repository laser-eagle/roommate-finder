import { randomBytes, createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { StorageError } from '@roommate/storage';

const digest = (s: string) => createHash('sha256').update(s).digest('hex');
export class FileOperators {
  constructor(private db: DatabaseSync) {
    db.exec(`CREATE TABLE IF NOT EXISTS file_operator (name TEXT PRIMARY KEY, code TEXT, expires INTEGER);
      CREATE TABLE IF NOT EXISTS file_session (digest TEXT PRIMARY KEY, name TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS file_ticket (digest TEXT PRIMARY KEY, actor TEXT NOT NULL, session TEXT NOT NULL,
        action TEXT NOT NULL, object TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS file_audit (at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
        object TEXT, outcome TEXT NOT NULL);`);
  }
  grant(name: string) {
    if (!/^(vpn:[1-9][0-9]*|local:[\w.-]{1,64})$/.test(name))
      throw Error('Use local:NAME or vpn:DEVICE_NUMBER');
    const code = name.startsWith('local:') ? randomBytes(32).toString('base64url') : null;
    this.db.prepare('INSERT OR REPLACE INTO file_operator VALUES (?,?,?)')
      .run(name, code && digest(code), Date.now() + 600000);
    return code;
  }
  revoke(name: string) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('DELETE FROM file_session WHERE name=?').run(name);
      this.db.prepare('DELETE FROM file_ticket WHERE actor=?').run(name);
      this.db.prepare('DELETE FROM file_operator WHERE name=?').run(name);
      this.db.exec('COMMIT');
    } catch (err) { this.db.exec('ROLLBACK'); throw err; }
  }
  unlock(code: string) {
    if (typeof code !== 'string' || code.length !== 43) throw new StorageError(403, 'Invalid unlock code');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const now = Date.now();
      const row = this.db.prepare('UPDATE file_operator SET code=NULL WHERE code=? AND expires>? RETURNING name')
        .get(digest(code), now);
      if (!row) throw new StorageError(403, 'Invalid or expired unlock code');
      const session = randomBytes(32).toString('base64url');
      this.db.prepare('DELETE FROM file_session WHERE expires<=?').run(now);
      this.db.prepare('INSERT INTO file_session VALUES (?,?,?)').run(digest(session), row.name, now + 900000);
      this.db.exec('COMMIT');
      return { session };
    } catch (err) { this.db.exec('ROLLBACK'); throw err; }
  }
  identity(device: string, session: string) {
    if (/^vpn:[1-9][0-9]*$/.test(device)) {
      return this.db.prepare('SELECT name FROM file_operator WHERE name=?').get(device) ? device : null;
    }
    if (device !== 'local' || !session) return null;
    return this.db.prepare(`SELECT s.name FROM file_session s JOIN file_operator o ON o.name=s.name
      WHERE s.digest=? AND s.expires>?`).get(digest(session), Date.now())?.name as string | undefined;
  }
  audit(actor: string, action: string, object: string | null, outcome: string) {
    this.db.prepare('INSERT INTO file_audit VALUES (?,?,?,?,?)').run(Date.now(), actor, action, object, outcome);
  }
  ticket(actor: string, session: string, action: string, object: string) {
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('DELETE FROM file_ticket WHERE expires<=?').run(Date.now());
    this.db.prepare('INSERT INTO file_ticket VALUES (?,?,?,?,?,?)')
      .run(digest(token), actor, session ? digest(session) : '', action, object, Date.now() + 30000);
    return token;
  }
  consume(token: string, action: string, object: string, allowed: boolean) {
    if (typeof token !== 'string' || token.length !== 43 || typeof object !== 'string' ||
        !['list','download'].includes(action) || typeof allowed !== 'boolean') throw new StorageError(403, 'Invalid operator ticket');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const now = Date.now();
      const r = this.db.prepare(`DELETE FROM file_ticket WHERE digest=? AND action=? AND object=? AND expires>?
        RETURNING actor,session`).get(digest(token), action, object, now);
      const granted = r && this.db.prepare('SELECT name FROM file_operator WHERE name=?').get(r.actor);
      const live = granted && (!String(r.actor).startsWith('local:') ||
        this.db.prepare('SELECT name FROM file_session WHERE digest=? AND name=? AND expires>?').get(r.session, r.actor, now));
      const authorized = Boolean(live && allowed);
      this.audit(r ? String(r.actor) : 'unverified', action, object, authorized ? 'authorized' : 'denied');
      this.db.exec('COMMIT');
      return { authorized };
    } catch (err) { this.db.exec('ROLLBACK'); throw err; }
  }
}
