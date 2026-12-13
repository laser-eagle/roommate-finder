import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { fixture, eventually } from './fixture.mjs';
import { reconcile } from '../dist/reconcile.js';

test('workers maintain Account and Profile ownership through the signed API', { timeout: 165000 }, async t => {
  const f = await fixture(t);
  const [account, other, profile, ghost] = Array.from({length:4}, () => randomUUID());
  async function createAccount(uuid) {
    await f.db.transaction(async tx => {
      const [email] = await tx.query("SELECT nextval(pg_get_serial_sequence('accounts.account_email','id'))::int AS id");
      const [a] = await tx.query(`INSERT INTO accounts.account(uuid,primary_email_id,status,created_at,updated_at,version)
        VALUES ($1,$2,'active',now(),now(),1) RETURNING id`, [uuid,email.id]);
      await tx.query(`INSERT INTO accounts.account_email(id,account_id,normalized_email,added_at)
        VALUES ($1,$2,$3,now())`, [email.id,a.id,uuid+'@example.test']);
    });
  }
  await f.db.query(`INSERT INTO profiles.personal_profile(uuid,account_uuid,interests,schema_version,version)
    VALUES ($1,$2,'[]',1,1)`, [profile,account]);
  await createAccount(other);
  const session = f.graph.session();
  try {
    await session.run(`CREATE (a:GraphResource {kind:'Account', key:$key, id:$id}),
      (o:GraphResource {kind:'Organization',key:'Organization/old'}),
      (a)-[:GRAPH_MEMBER_OF {source:'Membership/old'}]->(o), (:CommunityAccount {account_id:$id})`,
      { key:'Account/'+other, id:other });
  } finally { await session.close(); }
  await f.initialize();
  let first = await f.start();
  const signed = () => f.signer.service('graph');
  const path = (kind, id) => '/internal/graph/resources/' + kind + '/' + id;
  const read = async (kind, id, query = '') => {
    const response = await f.request(path(kind,id) + query, await signed());
    if (response.status === 404) return null;
    assert.equal(response.status, 200);
    return response.json();
  };
  async function ownership(owner) {
    const expected = [
      { type:'owned_by', from:'Profile/'+profile, to:'Account/'+owner },
      { type:'owns', from:'Account/'+owner, to:'Profile/'+profile },
    ];
    for (const [kind, id] of [['Account',owner],['Profile',profile]]) {
      const value = await eventually(() => read(kind,id), v => v?.relationships.length === 2 &&
        v.relationships.some(r => r.to === 'Account/'+owner), 'ownership on '+kind);
      assert.deepEqual(value.relationships,expected);
    }
  }
  assert.equal((await f.request(path('Profile',profile))).status, 401);
  assert.equal((await f.request(path('Profile',profile), await f.signer.actor('graph',account))).status, 403);
  for (const kind of ['Organization','Property','Listing','Membership']) {
    assert.equal((await f.request(path(kind,ghost), await signed())).status, 400);
  }
  await eventually(() => read('Profile',profile), v => v?.relationships.length === 0, 'profile before registration finishes');
  await createAccount(account);
  await ownership(account);
  const rename = await f.profileClient();
  assert.equal((await rename(account, account, 'First name')).status, 200);
  assert.equal((await rename(other, account, 'Wrong actor')).status, 403);
  // Keep the SQL owner and inverse owns edge intact. Revoke only the policy's directed edge.
  await f.stop(first);
  const permissions = f.graph.session();
  try {
    const nodes = { profile: 'Profile/' + profile, account: 'Account/' + account };
    await permissions.run('MATCH (:GraphResource {key:$profile})-[r:owned_by]->(:GraphResource {key:$account}) DELETE r', nodes);
    assert.equal((await rename(account, account, 'After revocation')).status, 403);
    const [row] = await f.db.query('SELECT full_name FROM profiles.personal_profile WHERE uuid=$1', [profile]);
    assert.equal(row.full_name, 'First name');
    await permissions.run('MATCH (p:GraphResource {key:$profile}), (a:GraphResource {key:$account}) CREATE (p)-[:owned_by {source:$profile}]->(a)', nodes);
    assert.equal((await rename(account, account, 'Restored')).status, 200);
  } finally { await permissions.close(); }
  first = await f.start();
  const page = await read('Account',account,'?limit=1');
  assert.ok(page.nextCursor);
  const next = await read('Account',account,'?limit=1&after='+encodeURIComponent(page.nextCursor));
  assert.equal(page.relationships.length,1);
  assert.equal(next.relationships.length,1);
  assert.deepEqual([page.relationships[0].type,next.relationships[0].type], ['owned_by','owns']);

  const check = f.graph.session();
  try {
    const inventory = await check.run('MATCH (n) RETURN labels(n) AS labels ORDER BY labels');
    assert.deepEqual(inventory.records.map(r => r.get('labels').sort().join(',')).sort(),
      ['Account,GraphResource','Account,GraphResource','CommunityAccount','GraphResource,Profile']);
  } finally { await check.close(); }

  const reassign = 'UPDATE profiles.personal_profile SET account_uuid=$1 WHERE uuid=$2';
  await assert.rejects(f.db.transaction(async tx => {
    await tx.query(reassign,[other,profile]);
    throw Error('rollback');
  }), /rollback/);
  await ownership(account);
  await f.start();
  await f.stop(first);
  await f.db.query(reassign,[other,profile]);
  await ownership(other);
  assert.deepEqual((await read('Account',account)).relationships, []);
  await f.stop();
  await f.db.query("UPDATE accounts.account SET status='deleted' WHERE uuid=$1",[other]);
  await f.start();
  await eventually(() => read('Account',other), v => v === null, 'replay soft deletion');
  assert.deepEqual((await read('Profile',profile)).relationships, []);
  await f.db.query("UPDATE accounts.account SET status='active' WHERE uuid=$1",[other]);
  await ownership(other);

  const restore = f.graph.session();
  try {
    await restore.run("CREATE (:GraphResource:Profile {key:$key,kind:'Profile',id:$id})", {key:'Profile/'+ghost,id:ghost});
    await restore.run('MATCH (n:GraphResource {key:$key}) DETACH DELETE n',{key:'Profile/'+profile});
  } finally { await restore.close(); }
  await reconcile();
  await eventually(() => read('Profile',ghost), v => v === null, 'remove restored orphan');
  await ownership(other);
  await f.db.query('DELETE FROM profiles.personal_profile WHERE uuid=$1',[profile]);
  await eventually(() => read('Profile',profile), v => v === null, 'delete profile');
  assert.deepEqual((await read('Account',other)).relationships, []);
});
