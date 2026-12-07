import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { FileOperators } from '../dist/file-operators.js';
import { Profiles } from '../dist/profiles.js';

test('file tickets are scoped, short-lived, single-use and checked against revocation', t => {
  const db = new DatabaseSync(':memory:'); t.after(() => db.close());
  const operators = new FileOperators(db);
  const name = 'local:reviewer';
  const code = operators.grant(name);
  const { session } = operators.unlock(code);
  assert.throws(() => operators.unlock(code), { status: 403 });
  assert.equal(operators.identity('local', session), name);
  const ticket = operators.ticket(name, session, 'download', 'lease');
  assert.equal(operators.consume(ticket, 'download', 'other', true).authorized, false);
  assert.equal(operators.consume(ticket, 'download', 'lease', true).authorized, true);
  assert.equal(operators.consume(ticket, 'download', 'lease', true).authorized, false);
  const expired = operators.ticket(name, session, 'list', '[]');
  db.exec('UPDATE file_session SET expires=0');
  assert.equal(operators.consume(expired, 'list', '[]', true).authorized, false);
  operators.grant('vpn:14');
  const pending = operators.ticket('vpn:14', '', 'download', 'lease');
  operators.revoke('vpn:14');
  assert.equal(operators.consume(pending, 'download', 'lease', true).authorized, false);
});

test('profile secrets stay encrypted and redacted across reloads, edits and credential replacement', async t => {
  const db = new DatabaseSync(':memory:'); t.after(() => db.close());
  const config = { BACKEND:'s3', BUCKET:'test-vault', ENDPOINT:'https://store.example.test', REGION:'eu-west-1' };
  const env = { STORAGE_PROFILE_KEY:randomBytes(32).toString('hex'), STORAGE_APPROVED_DESTINATIONS:JSON.stringify([config]) };
  const profiles = new Profiles(db,env);
  const creds = { ACCESS_KEY_ID:'access-test', SECRET_ACCESS_KEY:'secret-test', SESSION_TOKEN:'session-test' };
  const saved = await profiles.save({name:'S3 vault',config:{...config,...creds}}, async values =>
    assert.equal(values.SECRET_ACCESS_KEY, creds.SECRET_ACCESS_KEY));
  const stored = JSON.stringify(db.prepare('SELECT * FROM storage_profile').all());
  for (const v of Object.values(creds)) {
    assert.ok(!stored.includes(v));
    assert.ok(!JSON.stringify(profiles.list()).includes(v));
  }
  const reopened = new Profiles(db,env);
  assert.equal(reopened.values(saved.id).SESSION_TOKEN,creds.SESSION_TOKEN);
  await assert.rejects(reopened.save({name:'Elsewhere',config:{...config,BUCKET:'unapproved'}},async()=>{}), {status:403});
  await assert.rejects(reopened.save({...saved,name:'Edited',config},async()=>{ throw Error('offline'); }), /offline/);
  assert.equal(reopened.list()[0].name,'S3 vault');
  await reopened.save({...saved,name:'Host role',config,resetCredentials:true},async()=>{});
  assert.equal(reopened.values(saved.id).SECRET_ACCESS_KEY,undefined);
});
