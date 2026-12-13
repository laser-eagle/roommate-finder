import { errorCode } from './errors.js';
import { updateValues } from '../runtime/sql-safety.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { postgresFixture, uuid } from './helpers.js';
import { ensurePostgres, initializePostgres, provisionPostgres } from '../schema/postgresql.js';

test('fresh PostgreSQL schemas match current models and refuse existing schemas', { timeout: 30000 }, async () => {
  const { db, plans, openSource, close } = await postgresFixture();
  try {
    for (const plan of plans) {
      const source = await openSource(plan);
      await assert.rejects(initializePostgres(source,plan), e => errorCode(e) === '42P06');
      await ensurePostgres(source, plan);
      assert.equal(source.entityMetadatas.every(e=>e.schema===plan.config.namespace),true);
      const changes = await source.driver.createSchemaBuilder().log();
      assert.deepEqual(changes.upQueries.map(q=>q.query),[],`${plan.service} entity metadata differs from its schema`);
      await source.destroy();
    }
    const count = await db.query<Record<string, any>>("SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema','public')");
    assert.equal(count.rows[0].count, 116);
    const foreignKeys = await db.query<Record<string, any>>(`SELECT src.relname, src_ns.nspname AS source, dst_ns.nspname AS target
      FROM pg_constraint c JOIN pg_class src ON src.oid=c.conrelid JOIN pg_namespace src_ns ON src_ns.oid=src.relnamespace
      JOIN pg_class dst ON dst.oid=c.confrelid JOIN pg_namespace dst_ns ON dst_ns.oid=dst.relnamespace WHERE c.contype='f'`);
    assert.ok(foreignKeys.rows.length > 100);
    assert.ok(foreignKeys.rows.every(r => r.source === r.target));
    const leaked = await db.query<Record<string, any>>("SELECT tablename FROM pg_tables WHERE schemaname='accounts' AND (tablename LIKE '%verification%' OR tablename LIKE '%notification%')");
    assert.equal(leaked.rows.length, 0);
    const searchLeak = await db.query<Record<string, any>>("SELECT tablename FROM pg_tables WHERE schemaname='listings' AND tablename LIKE '%search%'");
    assert.equal(searchLeak.rows.length, 0);
    const plan = plans.find(p => p.service === 'authentication');
    const source = await openSource(plan);
    await source.query('DROP SCHEMA auth CASCADE');
    await assert.rejects(initializePostgres(source, { ...plan, config:{ ...plan.config, bootstrap:'postgresql/missing.js' } }), /Cannot find module/);
    assert.equal((await source.query("SELECT count(*)::int n FROM pg_namespace WHERE nspname='auth'"))[0].n,0);
    await ensurePostgres(source, plan);
    await source.query('ALTER TABLE auth.auth_principal ADD COLUMN replay_probe boolean');
    await assert.rejects(ensurePostgres(source, plan), /auth differs from its current entity definitions[\s\S]*DROP COLUMN "replay_probe"/);
    await source.query('SELECT replay_probe FROM auth.auth_principal');

  } finally { await close(); }
});

test('TypeORM repositories round-trip entity values without losing money precision', { timeout:30000 }, async () => {
  const { db, plans, insert, openSource, close } = await postgresFixture();
  try {
    const accounts = await openSource(plans.find(p=>p.service==='accounts'));
    const inserted=await insert('accounts.account',{status:'pending'});
    const repository=accounts.getRepository('Account');
    const account=await repository.findOneByOrFail({uuid:inserted.uuid});
    assert.equal(typeof account.id,'number');assert.equal(account.status,'pending');
    assert.throws(()=>updateValues(repository,{id:account.id+1}),/Invalid repository field/);
    assert.throws(()=>updateValues(repository,{uuid:uuid()}),/Invalid repository field/);
    await assert.rejects(insert('accounts.account',{uuid:account.uuid,status:'pending'}),e=>errorCode(e)==='23505');
    assert.ok(account.created_at instanceof Date);
    await repository.update({id:account.id},{status:'active'});
    assert.equal((await repository.findOneByOrFail({uuid:account.uuid})).status,'active');
    await accounts.destroy();
    const lease = await insert('rentals.lease_agreement',{ends_on:'2027-11-19'});
    const party = await insert('rentals.lease_party',{lease_id:lease.lease_id,party_role:'landlord'});
    const rentals = await openSource(plans.find(p=>p.service==='rentals'));
    const paymentId = uuid();
    const payments = rentals.getRepository('PaymentRecord');
    await payments.insert({payment_id:paymentId,lease_id:lease.lease_id,payer_account_id_ref:uuid(),recipient_party_id:party.party_id,amount_minor:'9007199254740993',currency:'USD',method:'manual',status:'posted',paid_at:new Date(),operation_key:uuid()});
    assert.equal((await payments.findOneByOrFail({payment_id:paymentId})).amount_minor,'9007199254740993');
    assert.equal((await db.query<Record<string, any>>('SELECT amount_minor::text AS amount FROM rentals.payment_record WHERE payment_id=$1',[paymentId])).rows[0].amount,'9007199254740993');
  } finally { await close(); }
});

test('local context rejects mismatched inventory and administrative account roles', { timeout: 30000 }, async () => {
  const { db, insert, close } = await postgresFixture();
  try {
    const account = await insert('accounts.account', { status:'pending' });
    const roles = await db.query<{ role_code: string }>('SELECT role_code FROM accounts.role ORDER BY role_code');
    assert.deepEqual(roles.rows.map(row => row.role_code), ['landlord', 'property_manager', 'renter', 'roommate_seeker']);
    await assert.rejects(insert('accounts.role', { role_code:'admin', description:'Platform administrator' }), e => errorCode(e) === '23514');
    await assert.rejects(insert('accounts.account_role', { account_id:account.id, role_code:'admin', status:'active', assigned_at:new Date() }), e => errorCode(e) === '23503');
    await assert.rejects(insert('privacy.account_block', { blocker_account_id:account.uuid, blocked_account_id:account.uuid }), e => errorCode(e) === '23514');
    const a = await insert('listings.property', { owner_account_id_ref:uuid() });
    const b = await insert('listings.property', { owner_account_id_ref:uuid() });
    const building = await insert('listings.building', { property_id:a.property_id });
    await assert.rejects(insert('listings.housing_unit', { property_id:b.property_id, building_id:building.building_id, occupancy_status:'vacant' }), e => errorCode(e) === '23503');
    const unit = await insert('listings.housing_unit', { property_id:a.property_id, occupancy_status:'vacant' });
    const room = await insert('listings.room', { unit_id:unit.unit_id, occupancy_status:'vacant' });
    await assert.rejects(insert('listings.waitlist_entry', { property_id:b.property_id, unit_id:unit.unit_id, room_id:room.room_id, status:'active' }), e => errorCode(e) === '23503');
    const applicant = uuid();
    await insert('listings.waitlist_entry', { property_id:a.property_id, applicant_account_id_ref:applicant, status:'active' });
    await assert.rejects(insert('listings.waitlist_entry', { property_id:a.property_id, applicant_account_id_ref:applicant, status:'active' }), e => errorCode(e) === '23505');
    const organization = uuid();
    const role = await insert('teams.team_role', { organization_id:organization });
    const team = await insert('teams.team', { organization_id:organization });
    await insert('teams.team_member', { team_id:team.team_id, organization_id:organization, team_role_id:role.team_role_id });
    await assert.rejects(insert('teams.team_member', { team_id:team.team_id, organization_id:uuid(), team_role_id:role.team_role_id }),e => errorCode(e) === '23503');
    const request = await insert('accounts.registration_request', { status:'pending', expires_at:'2026-11-20T12:00:00Z' });
    await assert.rejects(insert('accounts.requested_role', { registration_id:request.id, role_code:'admin' }), e => errorCode(e) === '23514');
  } finally { await close(); }
});

test('runtime grants permit owned tables but exclude other owners and schema changes', { timeout:30000 }, async () => {
  const { db, plans, openSource, close } = await postgresFixture();
  try {
    for (const plan of plans) {
      const source = await openSource(plan);
      await provisionPostgres(source,plan);
      await source.destroy();
    }
    await db.exec('SET ROLE roommate_accounts_runtime');
    await db.query<Record<string, any>>('SELECT * FROM accounts.account LIMIT 1');
    await db.query("SELECT nextval(pg_get_serial_sequence('accounts.account','id'))");
    await db.query("SELECT nextval(pg_get_serial_sequence('accounts.account_email','id'))");
    await assert.rejects(db.query<Record<string, any>>('SELECT * FROM auth.auth_principal LIMIT 1'),e => errorCode(e) ==='42501');
    await assert.rejects(db.exec('CREATE TABLE accounts.unowned_runtime_ddl (id integer)'),e => errorCode(e) ==='42501');
    await db.exec('RESET ROLE');
  } finally { await close(); }
});
