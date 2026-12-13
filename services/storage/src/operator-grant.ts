import { DatabaseSync } from 'node:sqlite';
import { required } from '@roommate/storage';
import { FileOperators } from './file-operators.js';

const [action, name] = process.argv.slice(2);
if (!name || !['grant', 'revoke'].includes(action)) throw Error('Usage: file-operator grant|revoke local:NAME|vpn:ID');
const db = new DatabaseSync(required(process.env, 'STORAGE_STATE'));
try {
  db.exec('PRAGMA busy_timeout=5000');
  const operators = new FileOperators(db);
  if (action === 'grant') console.log(operators.grant(name) ?? 'VPN device granted file access');
  else { operators.revoke(name); console.log('File access revoked'); }
} finally { db.close(); }
