import { IsNull, Repository } from 'typeorm';
import { sqlPage, primaryKey, updateValues } from '../runtime/sql-safety.js';
import { currentCollections } from '../schema/collections.js';
import { errorCode } from './errors.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { MongoClient, Long } from 'mongodb';
import { loadService, services } from '../dev/workspace.js';
import { getGraphDriverToken, getMongoClientToken } from '../nest/tokens.js';
import { getDataSourceToken } from '@nestjs/typeorm';
import { openOwner } from './nest-fixture.js';
import { createPostgresSource } from '../schema/postgresql.js';
import { postgresFixture, uuid } from './helpers.js';
import { graphDouble, mongoFixture, sampleDocument } from './runtime-fixtures.js';

test('all owners expose only their repositories, with database-backed reads and document writes', { timeout:45000 }, async () => {
  const pg = await postgresFixture();
  let mongo;
  const opened = [];
  try {
    mongo = await mongoFixture();
    let tables = 0, collections = 0, owners = 0;
    for (const service of await services()) {
      const { plans: history } = await loadService(service);
      const plans = history;
      if (!plans.length) continue;
      const sql = plans.find(plan => plan.store === 'postgresql');
      const graph = plans.find(plan => plan.store === 'neo4j');
      const source = sql ? await createPostgresSource(sql, pg.url) : undefined;
      const graphMock = graph ? graphDouble(graph.contract) : undefined;
      const overrides = new Map();
      if (source) overrides.set(getDataSourceToken(service), source);
      if (graphMock) overrides.set(getGraphDriverToken(service), graphMock.driver);
      const openedOwner = await openOwner(service, {
        POSTGRES_RUNTIME_URL:pg.url, MONGODB_RUNTIME_URL:mongo.url,
        NEO4J_RUNTIME_URL:'bolt://127.0.0.1:1', NEO4J_RUNTIME_USER:'test', NEO4J_RUNTIME_PASSWORD:'test',
      }, overrides);
      const handle = openedOwner.handle;
      opened.push(openedOwner); owners++;
      assert.deepEqual(Object.keys(handle ?? {}).filter(key => ['mongodb','neo4j'].includes(key)).sort(), plans.filter(plan=>plan.store!=='postgresql').map(plan => plan.store).sort());
      if (handle) assert.ok(Object.isFrozen(handle));
      if (sql) {
        assert.throws(()=>source.getRepository('other_owner').metadata, /No metadata/);
        for (const metadata of source.entityMetadatas) {
          assert.equal(metadata.schema, sql!.config.namespace);
          const rows=source.getRepository(metadata.target);
          assert.ok(rows instanceof Repository);
          await rows.find(sqlPage(rows,{limit:1})); tables++;
        }
      }
      const documents = plans.find(plan => plan.store === 'mongodb');
      if (documents) {
        assert.equal(handle.mongodb.collection, undefined);
        for (const definition of currentCollections(documents)) {
          const schema = definition.schema.$jsonSchema || definition.schema.$and.find(item => item.$jsonSchema).$jsonSchema;
          const value = sampleDocument(schema);
          if (definition.collection === 'conversation') value.kind = 'group';
          if (definition.collection === 'notification_preference') Object.assign(value, { enabled:true, frequency:'immediate', time_zone:'UTC' });
          if (definition.collection === 'commute_estimate') value.estimate_kind = 'route';
          const repository = handle.mongodb[definition.collection];
          await repository.insert(value);
          assert.equal((await repository.findById(value._id))._id, value._id);
          await assert.rejects(repository.findMany({}, { limit:101 }), /limit/);
          await assert.rejects(repository.updateById(value._id, { unexpected_field:true }), /Invalid repository field/);
          collections++;
        }
      }
      await openedOwner.close();
      await openedOwner.close();
      if (sql) {
        assert.equal(source.isInitialized, false);
        await assert.rejects(source.getRepository(source.entityMetadatas[0].target).find(), /not established|not connected|closed/i);
      }
      if (graphMock) assert.ok(graphMock.closed && graphMock.sessions.every(session => session.closed));
    }
    assert.deepEqual({ owners, tables, collections }, { owners:20, tables:116, collections:37 });
  } finally {
    await Promise.allSettled(opened.map(handle => handle.close()));
    if (mongo) await mongo.close();
    await pg.close();
  }
});

test('PostgreSQL repositories preserve exact amounts and atomic deferred ledger constraints', { timeout:30000 }, async () => {
  const pg = await postgresFixture();
  let handle;
  try {
    const ownerName='households';
    handle = await openOwner(ownerName,{ POSTGRES_RUNTIME_URL:pg.url });
    const sql = handle.source();
    const home = await sql.getRepository('household').save({ household_id:uuid(), created_by_account_id_ref:uuid(), name:'Home', status:'planning', currency:'USD', created_at:new Date() });
    const member = await sql.getRepository('household_member').save({ member_id:uuid(), household_id:home.household_id, account_id_ref:uuid(), role:'member', status:'active', joined_at:new Date() });
    const other = await sql.getRepository('household_member').save({ ...member, member_id:uuid(), account_id_ref:uuid() });
    const expense = { expense_id:uuid(), household_id:home.household_id, payer_member_id:member.member_id, description:'Rent', amount_minor:'9007199254740993', currency:'USD', operation_key:uuid(), incurred_at:new Date(), status:'posted' };
    let scoped;
    await sql.transaction(async tx => {
      scoped = tx;
      await tx.getRepository('shared_expense').insert(expense);
      await tx.getRepository('expense_share').insert({ expense_id:expense.expense_id, household_id:home.household_id, member_id:member.member_id, share_minor:'9007199254740992' });
      await tx.getRepository('expense_share').insert({ expense_id:expense.expense_id, household_id:home.household_id, member_id:other.member_id, share_minor:'1' });
    });
    assert.equal((await sql.getRepository('shared_expense').findOneBy({ expense_id:expense.expense_id })).amount_minor, expense.amount_minor);
    await assert.rejects(scoped.getRepository('household').find({...sqlPage(scoped.getRepository('household')),where:{}}), /released/);
    const failed = { ...expense, expense_id:uuid(), operation_key:uuid() };
    await assert.rejects(sql.transaction(tx => tx.getRepository('shared_expense').insert(failed)), error => errorCode(error) === '23514');
    assert.equal(await sql.getRepository('shared_expense').findOneBy({ expense_id:failed.expense_id }), null);
    await assert.rejects(sql.getRepository('shared_expense').insert({ ...failed, amount_minor:9007199254740992 }), /decimal string/);
    assert.throws(()=>primaryKey(sql.getRepository('household'),{}), /nonempty record/);
    assert.throws(()=>primaryKey(sql.getRepository('expense_share'),{expense_id:expense.expense_id}), /Every primary-key/);
    assert.throws(()=>sqlPage(sql.getRepository('household'),{limit:101}), /limit/);
    assert.throws(()=>sqlPage(sql.getRepository('household'),{offset:10001}), /offset/);
    assert.throws(()=>sqlPage(sql.getRepository('household'),{order:{unknown:'ASC'}}), /Invalid repository field/);
    await assert.rejects(sql.getRepository('household').findOneBy({household_id:undefined}), /undefined/);
    await assert.rejects(sql.getRepository('household').findOneBy({household_id:null}), /null/);
    await assert.rejects(sql.getRepository('household').find({...sqlPage(sql.getRepository('household')),where:{ 'accounts.account':uuid() }}), /not found/);
    assert.throws(()=>updateValues(sql.getRepository('household'),{household_id:uuid()}), /Invalid repository field/);
    assert.equal(await sql.getRepository('household').update({...{ household_id:home.household_id },...{ name:'Wrong' }},{ name:'Changed' }).then(result=>result.affected===1), false);
    assert.equal(await sql.getRepository('household').update({...{ household_id:home.household_id },...{ name:'Home' }},{ name:'Changed' }).then(result=>result.affected===1), true);
    assert.equal((await sql.getRepository('household').find({...sqlPage(sql.getRepository('household')),where:{ unit_id_ref:IsNull() }})).length, 1);
  } finally { if (handle) await handle.close(); await pg.close(); }
});

test('MongoDB repositories commit and roll back transactions without leaking session scope', { timeout:30000 }, async () => {
  const mongo = await mongoFixture();
  let handle;
  try {
    const ownerName='messaging';
    handle = await openOwner(ownerName,{ MONGODB_RUNTIME_URL:mongo.url });
    const documents = handle.handle.mongodb;
    const conversation = { _id:uuid(), kind:'group' as const, created_by_account_id_ref:uuid(), created_at:new Date(), schema_version:Long.fromString('9007199254740993') };
    let scoped;
    await documents.transaction(async tx => { scoped = tx; await tx.conversation.insert(conversation); });
    assert.equal((await documents.conversation.findById(conversation._id)).schema_version.toString(), '9007199254740993');
    await assert.rejects(scoped.conversation.findById(conversation._id), /transaction has ended/);
    const rolledBack = { ...conversation, _id:uuid() };
    await assert.rejects(documents.transaction(async tx => { await tx.conversation.insert(rolledBack); throw new Error('rollback'); }), /rollback/);
    assert.equal(await documents.conversation.findById(rolledBack._id), null);
    assert.equal(await documents.conversation.updateById(conversation._id, { kind:'group' }, { kind:'direct' }), false);
    await assert.rejects(documents.conversation.findMany({ $where:'return true' }), /Invalid repository field/);
    await assert.rejects(documents.conversation.findMany({ kind:{ $ne:'group' } }), /Query operators/);
    await assert.rejects(documents.conversation.updateById(conversation._id, { _id:uuid() }), /Invalid repository field/);
    assert.equal(await documents.conversation.deleteById(conversation._id), true);
  } finally { if (handle) await handle.close(); await mongo.close(); }
});

test('startup requires all runtime credentials and closes earlier connections on later failure', { timeout:30000 }, async () => {
  for (const service of await services()) {
    const { plans: history } = await loadService(service);
      const plans = history;
    if (!plans.length) continue;
    await assert.rejects(openOwner(service,{ POSTGRES_URL:'postgresql://admin-only' }), /runtime requires/);
  }
  const pg = await postgresFixture();
  let source, closed = 0;
  try {
    const plan = pg.plans.find(plan => plan.service === 'organizations');
    source = await createPostgresSource(plan, pg.url);
    const client = new MongoClient('mongodb://invalid');
    client.connect = async () => { throw new Error('secret-user:secret-pass'); };
    client.close = async () => { closed++; };
    await assert.rejects(openOwner('organizations', {
      POSTGRES_RUNTIME_URL:pg.url, MONGODB_RUNTIME_URL:'mongodb://secret-user:secret-pass@invalid',
    }, new Map([[getDataSourceToken('organizations'), source], [getMongoClientToken('organizations'), client]])),
    error => error instanceof Error && /organizations mongodb runtime initialization failed/.test(error.message) && !error.message.includes('secret-pass'));
    assert.equal(source.isInitialized, false);
    assert.equal(closed, 1);
  } finally { if (source?.isInitialized) await source.destroy(); await pg.close(); }
});
