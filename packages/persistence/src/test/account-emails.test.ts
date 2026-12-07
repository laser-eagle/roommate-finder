
import { openOwner } from './nest-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { postgresFixture,uuid } from './helpers.js';
import { provisionPostgres } from '../schema/postgresql.js';
import { errorCode } from './errors.js';

test('multiple emails preserve addresses and verification; primary changes and soft deletion retain history', { timeout:40000 }, async () => {
  const added=new Date('2020-01-01T00:00:00Z'),verified=new Date('2020-01-02T00:00:00Z');
  const pg=await postgresFixture();
  try {
    const source=await pg.openSource(pg.plans.find(p=>p.service==='accounts'));
    const account=await pg.insert('accounts.account',{status:'active',created_at:added,updated_at:added});
    const id=account.id,initialId=account.primary_email_id;
    // The fixture creates the immutable assignment; preserve its address in history checks.
    const [original]=await source.query('SELECT normalized_email FROM accounts.account_email WHERE id=$1',[initialId]);
    const oldAddress=original.normalized_email;
    await source.query('UPDATE accounts.account_email SET verified_at=$2 WHERE id=$1',[initialId,verified]);
    assert.equal(typeof id,'number');assert.equal(typeof account.uuid,'string');
    assert.equal('normalized_email' in account,false);
    assert.equal('email_verified_at' in account,false);
    const [initial]=await source.query('SELECT * FROM accounts.account_email WHERE id=$1',[initialId]);
    assert.equal(initial.normalized_email,oldAddress);
    assert.deepEqual(initial.added_at,added);
    assert.deepEqual(initial.verified_at,verified);
    assert.equal(initial.deleted_at,null);
    const [{id:newId}]=await source.query("SELECT nextval(pg_get_serial_sequence('accounts.account_email','id'))::integer id");
    await source.query(`INSERT INTO accounts.account_email (id,account_id,normalized_email,added_at)
      VALUES ($1,$2,'new@example.test',$3)`,[newId,id,added]);
    await assert.rejects(source.query('UPDATE accounts.account_email SET deleted_at=now() WHERE id=$1',[initialId]),e=>errorCode(e)==='23514');
    await source.transaction(async manager => {
      await manager.query('UPDATE accounts.account SET primary_email_id=$2 WHERE id=$1',[id,newId]);
      await manager.query('UPDATE accounts.account_email SET deleted_at=now() WHERE id=$1',[initialId]);
    });
    const [history]=await source.query('SELECT * FROM accounts.account_email WHERE id=$1',[initialId]);
    assert.ok(history.deleted_at instanceof Date);
    assert.deepEqual(history.verified_at,verified);
    await assert.rejects(source.query('UPDATE accounts.account SET primary_email_id=$2 WHERE id=$1',[id,initialId]),e=>errorCode(e)==='23514');
    await assert.rejects(source.query('DELETE FROM accounts.account_email WHERE id=$1',[initialId]),e=>errorCode(e)==='23514');
    await assert.rejects(source.query('UPDATE accounts.account_email SET deleted_at=null WHERE id=$1',[initialId]),e=>errorCode(e)==='23514');
    await assert.rejects(source.query("UPDATE accounts.account_email SET normalized_email='changed@example.test' WHERE id=$1",[newId]),e=>errorCode(e)==='23514');
    const [{id:other}]=await source.query('INSERT INTO accounts.account_email (account_id,normalized_email,added_at) VALUES ($1,$2,now()) RETURNING id',[id,oldAddress]);
    assert.equal((await source.query('SELECT verified_at FROM accounts.account_email WHERE id=$1',[other]))[0].verified_at,null);
    await assert.rejects(source.query(`INSERT INTO accounts.account_email (id,account_id,normalized_email,added_at)
      VALUES ($1,$2,$3,now())`,[999999,id,oldAddress]),e=>errorCode(e)==='23505');
    await pg.insert('accounts.account',{status:'pending'});
    const [second]=await source.query('SELECT * FROM accounts.account WHERE id<>$1',[id]);
    await assert.rejects(source.query('UPDATE accounts.account SET primary_email_id=$2 WHERE id=$1',[id,second.primary_email_id]),e=>errorCode(e)==='23503');
    const [{id:candidate}]=await source.query("SELECT nextval(pg_get_serial_sequence('accounts.account_email','id'))::integer id");
    await source.query(`INSERT INTO accounts.account_email (id,account_id,normalized_email,added_at)
      VALUES ($1,$2,'concurrent@example.test',now())`,[candidate,id]);
    const race=await Promise.allSettled([
      source.query('UPDATE accounts.account SET primary_email_id=$2 WHERE id=$1',[id,candidate]),
      source.query('UPDATE accounts.account_email SET deleted_at=now() WHERE id=$1',[candidate]),
    ]);
    assert.equal(race.filter(result=>result.status==='fulfilled').length,1);
    assert.equal(race.filter(result=>result.status==='rejected' && errorCode(result.reason)==='23514').length,1);
    await source.query('UPDATE accounts.account SET primary_email_id=$2 WHERE id=$1',[id,newId]);
    await source.query('UPDATE accounts.account_email SET deleted_at=now() WHERE id=$1 AND deleted_at IS NULL',[candidate]);
    await provisionPostgres(source,pg.plans.find(p=>p.service==='accounts'));
    await source.query('SET ROLE roommate_accounts_runtime');
    await assert.rejects(source.query('DELETE FROM accounts.account_email WHERE false'),e=>errorCode(e)==='42501');
    await source.query('RESET ROLE');
    await source.destroy();
    const ownerName='accounts';
    const handle=await openOwner(ownerName,{POSTGRES_RUNTIME_URL:pg.url});
    const {AccountEmailRepository}=await import('../../../../services/accounts/dist/persistence/postgresql/repositories/account_email.repository.js');
    const emails=handle.application.get(AccountEmailRepository);
    try {
      assert.equal(await emails.remove(other),true);
      assert.equal(await emails.remove(other),false);
      assert.equal((await emails.findActive(id)).length,1);
      assert.ok((await handle.source().getRepository('account_email').findOneBy({id:other}))!.deleted_at);
    } finally {await handle.close();}
  } finally {await pg.close();}
});
